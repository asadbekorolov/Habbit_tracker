// Personaj sprite sheet'larini BMI bo'yicha alohida shaffof WebP fayllarga kesadi.
//
//   node scripts/slice-characters.mjs <erkak.jpg> <ayol.jpg> [--preview <papka>]
//
// Kirish: 16:9 rasm, 2 qator × 9 figura (yuqorida BMI 18–26, pastda 27–35),
// har qator ostida yashil chiziq va raqamlar. Natija:
//   src/assets/character/male/bmi_18.webp … bmi_35.webp
//   src/assets/character/female/bmi_18.webp … bmi_35.webp
// (Vite import.meta.glob bilan ulanadi — utils/characterSprites.ts)
//
// Usul:
//  1. Fon rangi — rasm chetidagi piksellar medianasi (to'q ko'k, ~#0B111D).
//  2. Qatorlar yashil chiziq bo'yicha topiladi; chiziq va raqamlar kesib tashlanadi.
//  3. Ustunlar — oldingi plan piksellarining ustun proyeksiyasidagi bo'shliqlar.
//  4. Shaffof fon: katak chetidan flood-fill faqat fonga yaqin piksellar bo'ylab
//     yuradi, shuning uchun qora soch va konturlar (fondan ranggi bilan farq
//     qiladi — fon ko'kish, kontur neytral) yeyilmaydi. Chekka piksellarda alfa
//     masofaga qarab silliq o'zgaradi, rangdagi fon aralashmasi olib tashlanadi.
//     Qo'l va gavda orasidagi yopiq "cho'ntak"lar ham fon deb topiladi;
//     figuradan uzoqdagi shovqin va alohida mayda bo'laklar o'chiriladi.
//  5. Hamma figura bir xil o'lchamdagi kanvasga, oyoq tagi bir chiziqda
//     joylanadi — ilovada BMI almashganda personaj sakramaydi.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const BMI_FIRST = 18;
const PER_ROW = 9;
const OUT_DIR = path.resolve('src/assets/character');

// Masofa chegaralari (RGB evklid, fon rangidan)
const FILL_MAX = 13;   // flood-fill shu masofagacha fon bo'ylab yuradi
const ALPHA_LO = 7;    // bundan yaqin — to'liq shaffof
const ALPHA_HI = 16;   // bundan uzoq — to'liq ko'rinadi
const POCKET_MAX = 8;  // yopiq cho'ntak: hamma pikseli shu masofadan yaqin
const POCKET_MIN_AREA = 40;
const FG_COL = 30;     // ustun proyeksiyasi uchun "oldingi plan" chegarasi
const MARGIN = 14;     // kanvas chetidagi bo'sh joy (px)
const EDGE_KEEP = 2;   // figura chetidan shuncha px gacha yarim shaffof piksel qoladi
const MIN_PART = 60;   // bundan kichik alohida bo'lak — shovqin

const args = process.argv.slice(2);
const previewIdx = args.indexOf('--preview');
const previewDir = previewIdx >= 0 ? args[previewIdx + 1] : null;
const inputs = args.filter((a, i) => !a.startsWith('--') && (previewIdx < 0 || i !== previewIdx + 1));
if (inputs.length !== 2) {
  console.error('Foydalanish: node scripts/slice-characters.mjs <erkak.jpg> <ayol.jpg> [--preview <papka>]');
  process.exit(1);
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

async function loadSheet(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const border = { r: [], g: [], b: [] };
  const push = (x, y) => { const i = (y * W + x) * 3; border.r.push(data[i]); border.g.push(data[i + 1]); border.b.push(data[i + 2]); };
  for (let x = 0; x < W; x += 3) { push(x, 2); push(x, H - 3); }
  for (let y = 0; y < H; y += 3) { push(2, y); push(W - 3, y); }
  const bg = [median(border.r), median(border.g), median(border.b)];
  const dist = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) {
    const i = p * 3;
    dist[p] = Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
  }
  return { data, W, H, bg, dist };
}

/** Yashil chiziq qatorlari (ko'p piksel aniq yashil) -> chiziqlarning boshlanish qatorlari */
function findGreenLines({ data, W, H }) {
  const starts = [];
  let prev = false;
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (g > r + 40 && g > b + 10 && g > 80) n++;
    }
    const isLine = n > W / 2 * 0.5;
    if (isLine && !prev) starts.push(y);
    prev = isLine;
  }
  return starts;
}

function rowHasFg(sheet, y, thr = 40) {
  const { W, dist } = sheet;
  for (let x = 0; x < W; x++) if (dist[y * W + x] > thr) return true;
  return false;
}

/** Ikki qator figura: [yuqori, pastki] y-oraliqlari */
function findBands(sheet) {
  const lines = findGreenLines(sheet);
  if (lines.length !== 2) throw new Error(`2 ta yashil chiziq kutilgan, topildi: ${lines.join(',')}`);
  const [l1, l2] = lines;
  // Birinchi chiziqdan keyin: raqamlar bloki, bo'shliq, keyin pastki qator figuralari
  let y = l1 + 4;
  while (y < l2 && !rowHasFg(sheet, y)) y++;      // raqamlar boshi
  while (y < l2 && rowHasFg(sheet, y)) y++;       // raqamlar oxiri
  const numbersEnd = y;
  while (y < l2 && !rowHasFg(sheet, y, 20)) y++;  // figuralar boshi
  const secondTop = Math.max(numbersEnd + 4, y - 12);
  return [[0, l1 - 2], [secondTop, l2 - 2]];
}

/** Qator ichidagi 9 ta figuraning x-oraliqlari */
function findColumns(sheet, [y0, y1]) {
  const { W, dist } = sheet;
  const proj = new Int32Array(W);
  for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (dist[y * W + x] > FG_COL) proj[x]++;
  let segs = [];
  let start = -1;
  for (let x = 0; x <= W; x++) {
    const on = x < W && proj[x] > 2;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { segs.push([start, x - 1]); start = -1; }
  }
  segs = segs.filter(([a, b]) => b - a >= 15);
  while (segs.length > PER_ROW) {
    let best = 0;
    for (let i = 1; i < segs.length - 1; i++) {
      if (segs[i + 1][0] - segs[i][1] < segs[best + 1][0] - segs[best][1]) best = i;
    }
    segs.splice(best, 2, [segs[best][0], segs[best + 1][1]]);
  }
  if (segs.length !== PER_ROW) throw new Error(`${PER_ROW} ta figura kutilgan, topildi: ${segs.length}`);
  return segs;
}

const ramp = (d) => (d <= ALPHA_LO ? 0 : d >= ALPHA_HI ? 1 : (d - ALPHA_LO) / (ALPHA_HI - ALPHA_LO));

/** Bitta katakni kesib, fonini shaffof qiladi -> { rgba, w, h } (figura chegarasida) */
function cutFigure(sheet, x0, x1, y0, y1) {
  const { data, W, bg, dist } = sheet;
  const cw = x1 - x0, ch = y1 - y0;
  const alpha = new Float32Array(cw * ch).fill(1);
  const seen = new Uint8Array(cw * ch);
  const d = (cx, cy) => dist[(y0 + cy) * W + (x0 + cx)];

  // 1) Chetdan flood-fill (4 qo'shni)
  const queue = new Int32Array(cw * ch);
  let qh = 0, qt = 0;
  const seed = (cx, cy) => {
    const k = cy * cw + cx;
    if (!seen[k] && d(cx, cy) < FILL_MAX) { seen[k] = 1; queue[qt++] = k; }
  };
  for (let cx = 0; cx < cw; cx++) { seed(cx, 0); seed(cx, ch - 1); }
  for (let cy = 0; cy < ch; cy++) { seed(0, cy); seed(cw - 1, cy); }
  while (qh < qt) {
    const k = queue[qh++];
    const cx = k % cw, cy = (k / cw) | 0;
    alpha[k] = ramp(d(cx, cy));
    if (cx > 0) seed(cx - 1, cy);
    if (cx < cw - 1) seed(cx + 1, cy);
    if (cy > 0) seed(cx, cy - 1);
    if (cy < ch - 1) seed(cx, cy + 1);
  }

  // 2) Yopiq cho'ntaklar (qo'l va gavda orasi): faqat juda fonga yaqin piksellar
  const pocketSeen = new Uint8Array(cw * ch);
  for (let k0 = 0; k0 < cw * ch; k0++) {
    if (seen[k0] || pocketSeen[k0]) continue;
    const cx0 = k0 % cw, cy0 = (k0 / cw) | 0;
    if (d(cx0, cy0) >= POCKET_MAX) continue;
    const comp = [];
    qh = 0; qt = 0; queue[qt++] = k0; pocketSeen[k0] = 1;
    while (qh < qt) {
      const k = queue[qh++];
      comp.push(k);
      const cx = k % cw, cy = (k / cw) | 0;
      for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
        if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
        const nk = ny * cw + nx;
        if (!pocketSeen[nk] && !seen[nk] && d(nx, ny) < POCKET_MAX) { pocketSeen[nk] = 1; queue[qt++] = nk; }
      }
    }
    if (comp.length >= POCKET_MIN_AREA) {
      for (const k of comp) alpha[k] = 0;
      // Cho'ntak chekkasidagi bir qator piksel — silliq o'tish
      for (const k of comp) {
        const cx = k % cw, cy = (k / cw) | 0;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
          const nk = ny * cw + nx;
          if (alpha[nk] === 1) alpha[nk] = Math.min(1, ramp(d(nx, ny)) + 0.35);
        }
      }
    }
  }

  // 3) Shovqinni tozalash
  //  a) Fon tomondagi yarim shaffof piksellar faqat figura chetida (2 px) qoladi;
  //     undan uzoqdagi JPEG shovqini — to'liq shaffof.
  const solid = new Uint8Array(cw * ch);
  for (let k = 0; k < cw * ch; k++) solid[k] = !seen[k] && alpha[k] >= 1 ? 1 : 0;
  let near = solid;
  for (let step = 0; step < EDGE_KEEP; step++) {
    const next = near.slice();
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      const k = cy * cw + cx;
      if (near[k]) continue;
      if ((cx > 0 && near[k - 1]) || (cx < cw - 1 && near[k + 1]) || (cy > 0 && near[k - cw]) || (cy < ch - 1 && near[k + cw])) next[k] = 1;
    }
    near = next;
  }
  for (let k = 0; k < cw * ch; k++) if (seen[k] && !near[k]) alpha[k] = 0;
  //  b) Asosiy figuraga ulanmagan mayda bo'laklar (8 qo'shni) — o'chiriladi
  const label = new Int32Array(cw * ch).fill(-1);
  const comps = [];
  for (let k0 = 0; k0 < cw * ch; k0++) {
    if (alpha[k0] <= 0.05 || label[k0] >= 0) continue;
    const id = comps.length;
    const members = [];
    qh = 0; qt = 0; queue[qt++] = k0; label[k0] = id;
    while (qh < qt) {
      const k = queue[qh++];
      members.push(k);
      const cx = k % cw, cy = (k / cw) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < cw && ny < ch) {
          const nk = ny * cw + nx;
          if (label[nk] < 0 && alpha[nk] > 0.05) { label[nk] = id; queue[qt++] = nk; }
        }
      }
    }
    comps.push(members);
  }
  const largest = Math.max(...comps.map((c) => c.length));
  for (const c of comps) if (c.length < Math.max(MIN_PART, largest * 0.002)) for (const k of c) alpha[k] = 0;

  // 4) Figura chegarasi
  let minX = cw, minY = ch, maxX = -1, maxY = -1;
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    if (alpha[cy * cw + cx] > 0.5) {
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
    }
  }
  if (maxX < 0) throw new Error('Katakda figura topilmadi');
  const w = maxX - minX + 1, h = maxY - minY + 1;

  // 5) RGBA + fon aralashmasini olib tashlash (un-premultiply)
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (minY + y) * cw + (minX + x);
    const a = alpha[k];
    const si = ((y0 + minY + y) * W + (x0 + minX + x)) * 3;
    const o = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) {
      const v = a > 0 && a < 1 ? (data[si + c] - (1 - a) * bg[c]) / a : data[si + c];
      rgba[o + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
    rgba[o + 3] = Math.round(a * 255);
  }
  return { rgba, w, h };
}

async function main() {
  const genders = ['male', 'female'];
  const figures = []; // { gender, bmi, rgba, w, h }
  for (let gi = 0; gi < 2; gi++) {
    const sheet = await loadSheet(inputs[gi]);
    const bands = findBands(sheet);
    console.log(`${genders[gi]}: ${sheet.W}x${sheet.H}, fon rgb(${sheet.bg.join(',')}), qatorlar ${JSON.stringify(bands)}`);
    for (let r = 0; r < 2; r++) {
      const [y0, y1] = bands[r];
      const cols = findColumns(sheet, bands[r]);
      // Katak chegarasi — qo'shni figuralar orasidagi bo'shliq o'rtasi
      for (let c = 0; c < PER_ROW; c++) {
        const left = c === 0 ? 0 : Math.floor((cols[c - 1][1] + cols[c][0]) / 2);
        const right = c === PER_ROW - 1 ? sheet.W : Math.ceil((cols[c][1] + cols[c + 1][0]) / 2);
        const fig = cutFigure(sheet, left, right, y0, y1);
        figures.push({ gender: genders[gi], bmi: BMI_FIRST + r * PER_ROW + c, ...fig });
      }
    }
  }

  // Yagona kanvas: eng katta figura + chet; oyoq tagi bir chiziqda
  const canvasW = Math.max(...figures.map((f) => f.w)) + MARGIN * 2;
  const canvasH = Math.max(...figures.map((f) => f.h)) + MARGIN * 2;
  console.log(`kanvas ${canvasW}x${canvasH}`);

  for (const g of genders) fs.mkdirSync(path.join(OUT_DIR, g), { recursive: true });
  if (previewDir) fs.mkdirSync(previewDir, { recursive: true });

  let total = 0;
  for (const f of figures) {
    const left = Math.round((canvasW - f.w) / 2);
    const top = canvasH - MARGIN - f.h;
    const img = sharp({ create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: f.rgba, raw: { width: f.w, height: f.h, channels: 4 }, left, top }]);
    const out = path.join(OUT_DIR, f.gender, `bmi_${f.bmi}.webp`);
    const buf = await img.webp({ quality: 84, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer();
    fs.writeFileSync(out, buf);
    total += buf.length;
  }
  console.log(`${figures.length} ta fayl, jami ${(total / 1024).toFixed(0)} KB`);

  if (previewDir) {
    // Tekshirish uchun: shaxmat fonida va ilova fonida yonma-yon
    for (const g of genders) {
      const list = figures.filter((f) => f.gender === g);
      const cell = 160, scale = cell / canvasH;
      const cw = Math.round(canvasW * scale);
      const tiles = [];
      for (let i = 0; i < list.length; i++) {
        const file = path.join(OUT_DIR, g, `bmi_${list[i].bmi}.webp`);
        tiles.push({ input: await sharp(file).resize(cw, cell).toBuffer(), left: (i % 9) * (cw + 6), top: Math.floor(i / 9) * (cell + 6) });
      }
      const sheetW = 9 * (cw + 6), sheetH = 2 * (cell + 6);
      const checker = Buffer.alloc(sheetW * sheetH * 3);
      for (let y = 0; y < sheetH; y++) for (let x = 0; x < sheetW; x++) {
        const v = ((x >> 3) + (y >> 3)) & 1 ? 200 : 255;
        checker.fill(v, (y * sheetW + x) * 3, (y * sheetW + x) * 3 + 3);
      }
      await sharp(checker, { raw: { width: sheetW, height: sheetH, channels: 3 } }).composite(tiles).png().toFile(path.join(previewDir, `${g}-checker.png`));
      await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: '#090d16' } }).composite(tiles).png().toFile(path.join(previewDir, `${g}-dark.png`));
    }
    console.log(`ko'rish: ${previewDir}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
