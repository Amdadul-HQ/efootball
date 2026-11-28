// Reads the final score off a match screenshot, entirely in the viewer's own
// browser (Tesseract compiled to WebAssembly). Nothing is uploaded for this and
// it costs nothing to run. It is a check, never the verdict: OCR can misread,
// and a screenshot can be edited.
//
// eFootball's result screen shows "Team A [1] (logo) [7] Team B" with the two
// numbers in coloured boxes. Plain OCR skips those boxes, so we find the gap
// between the team names, cut each box out, clean it to black digits on white,
// and read the digit on its own.

/** a is the left (home) side of the screen, b the right. */
export type ReadScore = { a: number; b: number };

/**
 * Text fallback for other result screens: finds a "2 - 1" style score, ignoring
 * clocks like 90:00. OCR often misreads the dash, so a number, one or two stray
 * characters, then a number also counts, as a last resort.
 */
export function parseScore(text: string): ReadScore | null {
  const strict = /(?<![\d:.])(\d{1,2})\s*([-–—:])\s*(\d{1,2})(?![\d:.%])/g;
  const loose = /(?<![\d:.%])(\d{1,2})\s+[^\s\d%]{1,2}\s+(\d{1,2})(?![\d:.%])/g;
  const found: { a: number; b: number; rank: number }[] = [];
  for (const m of text.matchAll(strict)) {
    const colon = m[2] === ":";
    if (colon && m[3].length === 2) continue; // a clock, not a score
    found.push({ a: Number(m[1]), b: Number(m[3]), rank: colon ? 1 : 0 });
  }
  for (const m of text.matchAll(loose)) found.push({ a: Number(m[1]), b: Number(m[2]), rank: 2 });
  const best = found.filter((f) => f.a <= 30 && f.b <= 30).sort((x, y) => x.rank - y.rank)[0];
  return best ? { a: best.a, b: best.b } : null;
}

type Box = { x0: number; y0: number; x1: number; y1: number };
type Word = { text: string; bbox: Box };
type Line = { words: Word[] };
type Page = { data: { text: string; blocks?: { paragraphs: { lines: Line[] }[] }[] | null } };
type Engine = {
  recognize: (image: HTMLCanvasElement, options?: object, output?: object) => Promise<Page>;
  setParameters: (params: Record<string, string>) => Promise<unknown>;
};

let engine: Promise<Engine> | null = null;
function getEngine() {
  engine ??= import("tesseract.js").then(({ createWorker }) => createWorker("eng") as unknown as Promise<Engine>);
  return engine;
}

function draw(image: ImageBitmap, sx: number, sy: number, sw: number, sh: number, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx?.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Turns a cut-out score box into black digits on white: split light from dark
 * (Otsu), make the smaller group the ink, then drop every ink blob that touches
 * the edge of the cut-out (the box border, the team-name strip, the logo).
 */
function cleanDigitBox(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const lum = new Uint8Array(w * h);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2]);
    lum[i] = v;
    hist[v]++;
  }
  // Otsu threshold
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v];
    if (!wB) continue;
    const wF = w * h - wB;
    if (!wF) break;
    sumB += v * hist[v];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) {
      best = between;
      threshold = v;
    }
  }
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (lum[i] <= threshold) dark[i] = 1;
  // Look at the middle of the cut-out, where the box sits: its background is the majority there.
  let midDark = 0, midAll = 0;
  for (let y = Math.floor(h * 0.25); y < h * 0.75; y++)
    for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) {
      midAll++;
      midDark += dark[y * w + x];
    }
  const inkIsDark = midDark < midAll / 2;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ink[i] = dark[i] === (inkIsDark ? 1 : 0) ? 1 : 0;

  // Flood-fill ink touching the border, and remove it.
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop() as number;
    if (!ink[i]) continue;
    ink[i] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  for (let i = 0; i < w * h; i++) {
    const v = ink[i] ? 0 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function readDigits(tesseract: Engine, canvas: HTMLCanvasElement) {
  const { data } = await tesseract.recognize(canvas);
  const digits = data.text.replace(/\D/g, "");
  return digits.length >= 1 && digits.length <= 2 ? Number(digits) : null;
}

/**
 * The eFootball layout: "Team A [1] (logo) [7] Team B" across the top. OCR reads
 * the team names but not the boxed digits, so find the line whose names leave a
 * gap across the middle of the screen, then read each box in that gap.
 */
async function readScoreBoxes(tesseract: Engine, image: ImageBitmap): Promise<ReadScore | null> {
  const scale = Math.min(3, Math.max(1, 2000 / image.width));
  const top = draw(image, 0, 0, image.width, image.height * 0.5, scale);
  const page = await tesseract.recognize(top, {}, { blocks: true });
  const words = (page.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  const mid = top.width / 2;
  const names = words.filter((w) => /\p{L}.*\p{L}/u.test(w.text));
  const sameRow = (p: Word, q: Word) =>
    Math.min(p.bbox.y1, q.bbox.y1) - Math.max(p.bbox.y0, q.bbox.y0) >
    0.5 * Math.min(p.bbox.y1 - p.bbox.y0, q.bbox.y1 - q.bbox.y0);

  // OCR may put the two team names on separate "lines", so pair words by height on screen instead.
  const pairs = names
    .filter((w) => w.bbox.x1 < mid)
    .flatMap((left) => {
      const row = names.filter((w) => w !== left && sameRow(left, w));
      if (row.some((w) => w.bbox.x1 < mid && w.bbox.x0 > left.bbox.x1)) return []; // not the word nearest the middle
      const right = row.filter((w) => w.bbox.x0 > mid).sort((p, q) => p.bbox.x0 - q.bbox.x0)[0];
      return right ? [{ left, right }] : [];
    })
    .filter(({ left, right }) => {
      const gap = right.bbox.x0 - left.bbox.x1;
      return gap > top.width * 0.06 && gap < top.width * 0.35;
    })
    .sort((p, q) => p.left.bbox.y0 - q.left.bbox.y0);

  for (const { left, right } of pairs) {
    // Back to original pixels. The boxes are taller than the names, so pad vertically.
    const x0 = left.bbox.x1 / scale;
    const x1 = right.bbox.x0 / scale;
    const textH = Math.max(left.bbox.y1 - left.bbox.y0, right.bbox.y1 - right.bbox.y0) / scale;
    const y = Math.max(0, Math.min(left.bbox.y0, right.bbox.y0) / scale - textH * 0.45);
    const height = textH * 1.9;
    const part = (x1 - x0) * 0.36; // box, logo, box: each about a third of the gap

    await tesseract.setParameters({ tessedit_char_whitelist: "0123456789", tessedit_pageseg_mode: "7" });
    try {
      const up = Math.max(2, 90 / height);
      const a = await readDigits(tesseract, cleanDigitBox(draw(image, x0 + 2, y, part, height, up)));
      const b = await readDigits(tesseract, cleanDigitBox(draw(image, x1 - part - 2, y, part, height, up)));
      if (a !== null && b !== null && a <= 30 && b <= 30) return { a, b };
    } finally {
      await tesseract.setParameters({ tessedit_char_whitelist: "", tessedit_pageseg_mode: "3" });
    }
  }
  return null;
}

/** Returns the score found in the screenshot, or null when none could be read. */
export async function readScore(source: Blob | string): Promise<ReadScore | null> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const image = await createImageBitmap(blob);
  const tesseract = await getEngine();

  const boxed = await readScoreBoxes(tesseract, image);
  if (boxed) return boxed;

  // Other layouts: look for a written "2 - 1" in the upper part, then the whole screen.
  const scale = Math.min(2.5, Math.max(1, 1800 / image.width));
  for (const portion of [0.55, 1]) {
    const { data } = await tesseract.recognize(draw(image, 0, 0, image.width, image.height * portion, scale));
    const score = parseScore(data.text);
    if (score) return score;
  }
  return null;
}

/** Same score, whichever side each number was written on. */
export function sameScore(read: ReadScore, s1: number, s2: number) {
  return (read.a === s1 && read.b === s2) || (read.a === s2 && read.b === s1);
}
