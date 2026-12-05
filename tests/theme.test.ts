// Mavzu: palitra, rang matematikasi, saqlangan qiymatni tekshirish (src/utils/theme.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACCENT_IDS, BACKGROUND_IDS, DEFAULT_THEME, SHADES, THEME_VARIABLE_NAMES,
  accentRamp, accentSwatch, brandHex, fitGamut, isDefaultTheme, oklchToRgb, parseThemePrefs,
  rampFromHue, rgbToHex, themeVariables,
} from "../src/utils/theme.ts";

const dist = (a: string, b: string) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return Math.max(...x.map((v, i) => Math.abs(v - y[i])));
};

test("OKLCH -> hex Tailwind qiymatlariga yaqin (doiradan tashqari to'yinganlik kamaytiriladi)", () => {
  assert.ok(dist(brandHex(DEFAULT_THEME), "#00bc7d") <= 12, brandHex(DEFAULT_THEME));
  assert.ok(dist(accentSwatch("violet"), "#8e51ff") <= 12, accentSwatch("violet"));
  assert.ok(dist(accentSwatch("sky"), "#00a6f4") <= 12, accentSwatch("sky"));
  assert.equal(rgbToHex(oklchToRgb([1, 0, 0])), "#ffffff");
  assert.equal(rgbToHex(oklchToRgb([0, 0, 0])), "#000000");
});

test("standart mavzu hech narsani o'zgartirmaydi", () => {
  assert.deepEqual(themeVariables(DEFAULT_THEME), {});
  assert.equal(isDefaultTheme(DEFAULT_THEME), true);
  assert.equal(isDefaultTheme({ ...DEFAULT_THEME, hue: 10 }), true, "tus faqat custom uchun");
});

test("rang va fon o'zgaruvchilari to'liq va boshqariladigan ro'yxatda", () => {
  const vars = themeVariables({ accent: "violet", hue: 0, bg: "amoled" });
  for (const s of SHADES) {
    assert.match(vars[`--color-emerald-${s}`], /^oklch\(/);
    assert.match(vars[`--color-teal-${s}`], /^oklch\(/);
  }
  assert.match(vars["--brand-rgb"], /^\d+ \d+ \d+$/);
  assert.equal(vars["--app-bg"], "#000000");
  assert.equal(vars["--background"], "#000000");
  for (const k of Object.keys(vars)) assert.ok(THEME_VARIABLE_NAMES.includes(k), `${k} tozalash ro'yxatida`);
  // Faqat fon almashsa — rang o'zgaruvchilari yo'q
  assert.deepEqual(Object.keys(themeVariables({ ...DEFAULT_THEME, bg: "ocean" })).sort(), ["--app-bg", "--background"]);
});

test("o'z rangi: har qanday tus ekran rang doirasida, yorqinlik zumraddek", () => {
  for (let h = 0; h < 360; h += 15) {
    const ramp = rampFromHue(h);
    for (const s of SHADES) {
      const [l, c, hh] = ramp[s];
      assert.deepEqual(fitGamut([l, c, hh]), [l, c, hh], `h=${h} ${s} doirada`);
    }
    assert.ok(ramp[50][0] > ramp[500][0] && ramp[500][0] > ramp[950][0], "och -> to'q");
  }
  assert.deepEqual(accentRamp({ accent: "custom", hue: 400, bg: "night" })[500], rampFromHue(40)[500]);
});

test("saqlangan qiymat buzilgan bo'lsa — standart", () => {
  assert.deepEqual(parseThemePrefs(null), DEFAULT_THEME);
  assert.deepEqual(parseThemePrefs("{buzuq"), DEFAULT_THEME);
  assert.deepEqual(parseThemePrefs('{"accent":"qizil","bg":"oq","hue":"x"}'), DEFAULT_THEME);
  assert.deepEqual(parseThemePrefs('{"accent":"custom","hue":-30,"bg":"plum"}'), { accent: "custom", hue: 330, bg: "plum" });
  assert.deepEqual(parseThemePrefs({ accent: "blue", hue: 12.6, bg: "amoled" }), { accent: "blue", hue: 13, bg: "amoled" });
  assert.ok(ACCENT_IDS.includes("emerald") && BACKGROUND_IDS.includes("night"));
});

test("o'z rangi joriy rang tusidan boshlanadi", async () => {
  const { accentHue } = await import("../src/utils/theme.ts");
  assert.equal(accentHue(DEFAULT_THEME), 163);
  assert.equal(accentHue({ accent: "violet", hue: 0, bg: "night" }), 293);
  assert.equal(accentHue({ accent: "custom", hue: 40, bg: "night" }), 40);
});
