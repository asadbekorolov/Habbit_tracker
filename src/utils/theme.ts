// Ilova mavzusi: asosiy (urg'u) rang va fon. Sof modul — DOM'siz, testlanadi.
// Qo'llash: services/themeService.ts.
//
// Butun UI Tailwind'ning `emerald-*` (va unga juft `teal-*`) ranglarida
// yozilgan; Tailwind 4 ularni `var(--color-emerald-500)` orqali chizadi.
// Shuning uchun mavzu shu o'zgaruvchilarni almashtiradi — 700+ joyni
// qayta yozish shart emas. Standart: neon yashil + tungi qora.

export const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Shade = (typeof SHADES)[number];

/** [L (0..1), C, H] */
export type Oklch = [number, number, number];
export type Ramp = Record<Shade, Oklch>;

export type AccentId =
  | "emerald" | "cyan" | "sky" | "blue" | "violet" | "fuchsia" | "pink" | "lime" | "amber";
export type BackgroundId = "night" | "amoled" | "graphite" | "ocean" | "plum" | "forest";

export interface ThemePrefs {
  /** Tayyor rang yoki "custom" (o'z rangi — `hue`) */
  accent: AccentId | "custom";
  /** 0..360, faqat custom uchun */
  hue: number;
  bg: BackgroundId;
}

export const DEFAULT_THEME: ThemePrefs = { accent: "emerald", hue: 162, bg: "night" };

/** Tailwind 4 palitralari (oklch), "L C H" — 50..950 */
const PALETTES: Record<AccentId, string> = {
  emerald: "97.9 .021 166.1;95 .052 163.1;90.5 .093 164.2;84.5 .143 165;76.5 .177 163.2;69.6 .17 162.5;59.6 .145 163.2;50.8 .118 165.6;43.2 .095 166.9;37.8 .077 168.9;26.2 .051 172.6",
  cyan: "98.4 .019 200.9;95.6 .045 203.4;91.7 .08 205;86.5 .127 207.1;78.9 .154 211.5;71.5 .143 215.2;60.9 .126 221.7;52 .105 223.1;45 .085 224.3;39.8 .07 227.4;30.2 .056 229.7",
  sky: "97.7 .013 236.6;95.1 .026 236.8;90.1 .058 230.9;82.8 .111 230.3;74.6 .16 232.7;68.5 .169 237.3;58.8 .158 242;50 .134 242.7;44.3 .11 240.8;39.1 .09 240.9;29.3 .066 243.2",
  blue: "97 .014 254.6;93.2 .032 255.6;88.2 .059 254.1;80.9 .105 251.8;70.7 .165 254.6;62.3 .214 259.8;54.6 .245 262.9;48.8 .243 264.4;42.4 .199 265.6;37.9 .146 265.5;28.2 .091 267.9",
  violet: "96.9 .016 293.8;94.3 .029 294.6;89.4 .057 293.3;81.1 .111 293.6;70.2 .183 293.5;60.6 .25 292.7;54.1 .281 293;49.1 .27 292.6;43.2 .232 292.8;38 .189 293.7;28.3 .141 291.1",
  fuchsia: "97.7 .017 320.1;95.2 .037 318.9;90.3 .076 319.6;83.3 .145 321.4;74 .238 322.2;66.7 .295 322.2;59.1 .293 322.9;51.8 .253 323.9;45.2 .211 324.6;40.1 .17 325.6;29.3 .136 325.7",
  pink: "97.1 .014 343.2;94.8 .028 342.3;89.9 .061 343.2;82.3 .12 346;71.8 .202 349.8;65.6 .241 354.3;59.2 .249 .6;52.5 .223 4;45.9 .187 3.8;40.8 .153 2.4;28.4 .109 3.9",
  lime: "98.6 .031 120.8;96.7 .067 122.3;93.8 .127 124.3;89.7 .196 126.7;84.1 .238 128.9;76.8 .233 130.9;64.8 .2 131.7;53.2 .157 131.6;45.3 .124 130.9;40.5 .101 131.1;27.4 .072 132.1",
  amber: "98.7 .022 95.3;96.2 .059 95.6;92.4 .12 95.7;87.9 .169 91.6;82.8 .189 84.4;76.9 .188 70.1;66.6 .179 58.3;55.5 .163 49;47.3 .137 46.2;41.4 .112 45.9;27.9 .077 45.6",
};

export const ACCENT_IDS = Object.keys(PALETTES) as AccentId[];

/** Fon: sahifa rangi (qorong'i mavzu doim — matnlar och rangda) */
export const BACKGROUNDS: Record<BackgroundId, string> = {
  night: "#090D16",
  amoled: "#000000",
  graphite: "#121316",
  ocean: "#06141F",
  plum: "#120B1C",
  forest: "#07130E",
};
export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[];

function parsePalette(s: string): Ramp {
  const parts = s.split(";").map((x) => x.split(" ").map(Number));
  const out = {} as Ramp;
  SHADES.forEach((shade, i) => {
    const [l, c, h] = parts[i];
    out[shade] = [l / 100, c, h];
  });
  return out;
}

// ─── Rang matematikasi (OKLCH -> sRGB) ──────────────────────────────────
function oklchToLinear([l, c, h]: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((x) => x >= -0.0005 && x <= 1.0005);

/** sRGB ichiga sig'maydigan to'yinganlikni (C) rang tusini saqlagan holda kamaytiradi */
export function fitGamut([l, c, h]: Oklch): Oklch {
  if (inGamut(oklchToLinear([l, c, h]))) return [l, c, h];
  let lo = 0;
  let hi = c;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear([l, mid, h]))) lo = mid;
    else hi = mid;
  }
  return [l, lo, h];
}

/** OKLCH -> [r, g, b] 0..255 */
export function oklchToRgb(color: Oklch): [number, number, number] {
  const enc = (x: number) => {
    const v = Math.min(1, Math.max(0, x));
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(s * 255);
  };
  const [r, g, b] = oklchToLinear(fitGamut(color));
  return [enc(r), enc(g), enc(b)];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const oklchCss = ([l, c, h]: Oklch) => `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)})`;

// ─── Palitra ────────────────────────────────────────────────────────────
const EMERALD = parsePalette(PALETTES.emerald);

/** O'z rangi: zumrad palitrasining yorug'lik/to'yinganlik "shakli", tanlangan tus bilan */
export function rampFromHue(hue: number): Ramp {
  const h = ((hue % 360) + 360) % 360;
  const out = {} as Ramp;
  for (const s of SHADES) {
    const [l, c] = EMERALD[s];
    out[s] = fitGamut([l, c, h]);
  }
  return out;
}

/** Juft rang (Tailwind teal o'rnida — gradientlarning ikkinchi uchi): tus biroz siljigan */
export function partnerRamp(ramp: Ramp, shift = 18): Ramp {
  const out = {} as Ramp;
  for (const s of SHADES) {
    const [l, c, h] = ramp[s];
    out[s] = fitGamut([l, c * 0.9, (h + shift + 360) % 360]);
  }
  return out;
}

export function accentRamp(prefs: ThemePrefs): Ramp {
  return prefs.accent === "custom" ? rampFromHue(prefs.hue) : parsePalette(PALETTES[prefs.accent]);
}

/** Joriy rangning tusi — "O'z rangim" shu yerdan boshlanadi */
export function accentHue(p: ThemePrefs): number {
  return p.accent === "custom" ? p.hue : Math.round(parsePalette(PALETTES[p.accent])[500][2]);
}

/** Tanlash tugmasi uchun namuna rang (500) */
export function accentSwatch(id: AccentId | "custom", hue = DEFAULT_THEME.hue): string {
  const ramp = id === "custom" ? rampFromHue(hue) : parsePalette(PALETTES[id]);
  return rgbToHex(oklchToRgb(ramp[500]));
}

export function isDefaultTheme(p: ThemePrefs): boolean {
  return p.accent === DEFAULT_THEME.accent && p.bg === DEFAULT_THEME.bg;
}

/**
 * DOM'ga yoziladigan CSS o'zgaruvchilari. Standart mavzuda — bo'sh
 * (theme.css dagi asl qiymatlar ishlaydi, hech narsa o'zgarmaydi).
 */
export function themeVariables(p: ThemePrefs): Record<string, string> {
  const vars: Record<string, string> = {};
  if (p.accent !== "emerald") {
    const ramp = accentRamp(p);
    const partner = partnerRamp(ramp);
    for (const s of SHADES) {
      vars[`--color-emerald-${s}`] = oklchCss(ramp[s]);
      vars[`--color-teal-${s}`] = oklchCss(partner[s]);
    }
    vars["--brand-rgb"] = oklchToRgb(ramp[500]).join(" ");
    vars["--brand-light-rgb"] = oklchToRgb(ramp[400]).join(" ");
    vars["--brand"] = rgbToHex(oklchToRgb(ramp[500]));
  }
  if (p.bg !== "night") {
    vars["--app-bg"] = BACKGROUNDS[p.bg];
    vars["--background"] = BACKGROUNDS[p.bg];
  }
  return vars;
}

/** Barcha boshqariladigan o'zgaruvchilar nomi (standartga qaytishda tozalash uchun) */
export const THEME_VARIABLE_NAMES: readonly string[] = [
  ...SHADES.flatMap((s) => [`--color-emerald-${s}`, `--color-teal-${s}`]),
  "--brand-rgb", "--brand-light-rgb", "--brand", "--app-bg", "--background",
];

/** Asosiy rang hex (three.js, kanvas va h.k. uchun) */
export function brandHex(p: ThemePrefs, shade: Shade = 500): string {
  return rgbToHex(oklchToRgb(accentRamp(p)[shade]));
}

export function backgroundHex(p: ThemePrefs): string {
  return BACKGROUNDS[p.bg];
}

/** localStorage dan o'qilgan qiymatni tekshiradi (buzilgan bo'lsa — standart) */
export function parseThemePrefs(raw: unknown): ThemePrefs {
  let v: unknown = raw;
  if (typeof raw === "string") {
    try { v = JSON.parse(raw); } catch { return { ...DEFAULT_THEME }; }
  }
  if (!v || typeof v !== "object") return { ...DEFAULT_THEME };
  const o = v as Partial<Record<keyof ThemePrefs, unknown>>;
  const accent = o.accent === "custom" || ACCENT_IDS.includes(o.accent as AccentId) ? (o.accent as ThemePrefs["accent"]) : DEFAULT_THEME.accent;
  const hue = typeof o.hue === "number" && Number.isFinite(o.hue) ? ((Math.round(o.hue) % 360) + 360) % 360 : DEFAULT_THEME.hue;
  const bg = BACKGROUND_IDS.includes(o.bg as BackgroundId) ? (o.bg as BackgroundId) : DEFAULT_THEME.bg;
  return { accent, hue, bg };
}
