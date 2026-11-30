// Jins + BMI bo'yicha personaj rasmi: bosqich formulasi va 36 ta fayl.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BMI_SPRITE_MAX, BMI_SPRITE_MIN, bmiCategory, bmiStep, spriteKey,
} from "../src/utils/characterAssets.ts";
import { computeBmi } from "../src/utils/characterState.ts";

test("bmiStep: butun qism, 18..35 oralig'i", () => {
  assert.equal(bmiStep(22.2), 22);
  assert.equal(bmiStep(22.9), 22);
  assert.equal(bmiStep(23.0), 23);
  assert.equal(bmiStep(23.5), 23);
  assert.equal(bmiStep(17.9), 18, "pastki chegara");
  assert.equal(bmiStep(12), 18);
  assert.equal(bmiStep(35.99), 35);
  assert.equal(bmiStep(48), 35, "yuqori chegara");
  assert.equal(bmiStep(Number.NaN), 22, "noma'lum — o'rtacha");
  assert.equal(bmiStep(Infinity), 22);
});

test("bmiStep: kasr xatosi tufayli 23 -> 22 bo'lib qolmaydi", () => {
  for (const h of [150, 160, 165, 170, 175, 180, 190]) {
    for (let step = 18; step <= 35; step++) {
      const w = step * (h / 100) ** 2;
      assert.equal(bmiStep(computeBmi(h, w).raw), step, `${h} sm, ${w} kg`);
    }
  }
});

test("vazn o'zgarsa rasm bosqichi o'zgaradi (68 -> 74 kg, 176 sm: 21 -> 23)", () => {
  assert.equal(bmiStep(computeBmi(176, 68).raw), 21);
  assert.equal(bmiStep(computeBmi(176, 74).raw), 23);
  assert.equal(spriteKey("female", computeBmi(176, 74).raw), "female/bmi_23");
  assert.equal(spriteKey("male", computeBmi(null, null).raw), "male/bmi_22", "standart 175 sm / 70 kg");
});

test("BMI toifasi", () => {
  assert.equal(bmiCategory(18.4), "under");
  assert.equal(bmiCategory(18.5), "normal");
  assert.equal(bmiCategory(24.9), "normal");
  assert.equal(bmiCategory(25), "over");
  assert.equal(bmiCategory(29.9), "over");
  assert.equal(bmiCategory(30), "obese");
});

test("36 ta WebP fayl mavjud (2 jins × BMI 18–35)", () => {
  for (const g of ["male", "female"] as const) {
    for (let bmi = BMI_SPRITE_MIN; bmi <= BMI_SPRITE_MAX; bmi++) {
      const file = new URL(`../src/assets/character/${g}/bmi_${bmi}.webp`, import.meta.url);
      assert.ok(fs.existsSync(file), `${g}/bmi_${bmi}.webp yo'q`);
      const head = fs.readFileSync(file).subarray(0, 12).toString("latin1");
      assert.ok(head.startsWith("RIFF") && head.endsWith("WEBP"), `${g}/bmi_${bmi}.webp — WebP emas`);
    }
  }
});

test("rasmlar Vite import orqali ulanadi (public/ dagi qatiy yo'l emas)", () => {
  const mod = fs.readFileSync(new URL("../src/utils/characterSprites.ts", import.meta.url), "utf8");
  assert.ok(mod.includes('import.meta.glob<string>("../assets/character/*/bmi_*.webp"'), "glob naqshi");
  assert.ok(!fs.existsSync(new URL("../public/assets/character/male", import.meta.url)), "eski public nusxasi qolmagan");
  const hook = fs.readFileSync(new URL("../src/hooks/useCharacterAvatar.ts", import.meta.url), "utf8");
  assert.ok(hook.includes("characterSpriteUrl(gender, raw)"));
});
