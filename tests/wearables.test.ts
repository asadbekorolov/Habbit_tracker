// 2D personaj: kiyim katalogi (060 bilan bir xil), holat mantiqi, skelet va
// rasm manifesti.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  WEARABLES, WEARABLE_SLOTS, EMPTY_LOADOUT, normalizeLoadout, normalizeOwned, normalizeWearablesState, withSlot, getWearable,
} from "../src/utils/wearables.ts";
import {
  bodyTierOf, computeBmi, contextStateOf, isSportHabit, normalizeGender, tashkentHour,
} from "../src/utils/characterState.ts";
import { bodyDims, GROUND_Y, LEN, solveRig, solveTwoBone } from "../src/utils/characterRig.ts";
import { parseManifest, resolveLayer } from "../src/utils/characterAssets.ts";

test("kiyim katalogi 060 migratsiyasi bilan bir xil (id, slot, narx)", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/060_character_wearables.sql", import.meta.url), "utf8");
  const rows = [...sql.matchAll(/\('([a-z_]+)',\s*'(head|top|bottom|shoes)',\s*(\d+),\s*\d+\)/g)]
    .map((m) => ({ id: m[1], slot: m[2], price: Number(m[3]) }));
  assert.equal(rows.length, WEARABLES.length);
  for (const r of rows) {
    const w = getWearable(r.id);
    assert.ok(w, `frontendda yo'q: ${r.id}`);
    assert.equal(w!.slot, r.slot, r.id);
    assert.equal(w!.price, r.price, r.id);
  }
  for (const slot of WEARABLE_SLOTS) assert.ok(WEARABLES.some((w) => w.slot === slot), slot);
});

test("normalizeLoadout: noma'lum va boshqa slotdagi kiyim — null", () => {
  assert.deepEqual(normalizeLoadout(null), EMPTY_LOADOUT);
  assert.deepEqual(
    normalizeLoadout({ head: "head_cap", top: "shoes_neon", bottom: "xyz", shoes: "shoes_neon", extra: "top_hoodie" }),
    { head: "head_cap", top: null, bottom: null, shoes: "shoes_neon" },
  );
  assert.deepEqual(normalizeOwned(["head_cap", "head_cap", "nope", 5]), ["head_cap"]);
  assert.deepEqual(normalizeWearablesState({ owned: "x", loadout: [] }), { owned: [], loadout: EMPTY_LOADOUT });
});

test("withSlot: kiyish, yechish va noto'g'ri slot", () => {
  const a = withSlot(EMPTY_LOADOUT, "top", "top_hoodie");
  assert.equal(a.top, "top_hoodie");
  assert.equal(EMPTY_LOADOUT.top, null, "asl obyekt o'zgarmaydi");
  assert.equal(withSlot(a, "top", null).top, null);
  assert.equal(withSlot(a, "head", "top_tshirt"), a, "boshqa slotdagi kiyim qo'yilmaydi");
});

test("qomat: BMI va standart qiymatlar", () => {
  assert.equal(computeBmi(null, null).bmi, 22.9);
  assert.equal(bodyTierOf(18.4), "slim");
  assert.equal(bodyTierOf(18.5), "athletic");
  assert.equal(bodyTierOf(24.9), "athletic");
  assert.equal(bodyTierOf(25), "robust");
  assert.equal(normalizeGender("female"), "female");
  assert.equal(normalizeGender(null), "male");
  assert.equal(normalizeGender("x"), "male");
});

test("kontekst: sport odati, tong va kech", () => {
  assert.equal(isSportHabit("Ertalab yugurish"), true);
  assert.equal(isSportHabit("Утренняя пробежка"), true);
  assert.equal(isSportHabit("Kitob o'qish"), false);
  assert.equal(contextStateOf(14, "Sport zal"), "shoe_tie");
  assert.equal(contextStateOf(23, "Turnik"), "resting", "tunda dam olish sportdan ustun");
  assert.equal(contextStateOf(5, null), "morning_stretch");
  assert.equal(contextStateOf(8, "Suv ichish"), "morning_stretch");
  assert.equal(contextStateOf(9, null), "idle");
  assert.equal(contextStateOf(21, null), "idle");
  assert.equal(contextStateOf(22, null), "resting");
  assert.equal(contextStateOf(4, null), "resting");
  assert.equal(tashkentHour(new Date("2026-01-01T00:30:00Z")), 5, "Toshkent UTC+5");
});

test("IK: bo'g'in uzunliklari saqlanadi, yetadigan nishonga aniq tegadi", () => {
  const a = { x: 100, y: 100 };
  const r = solveTwoBone(a, { x: 130, y: 150 }, 36, 32, "out");
  assert.ok(Math.abs(Math.hypot(r.mid.x - a.x, r.mid.y - a.y) - 36) < 0.01);
  assert.ok(Math.abs(Math.hypot(r.end.x - r.mid.x, r.end.y - r.mid.y) - 32) < 0.01);
  assert.ok(Math.abs(r.end.x - 130) < 0.01 && Math.abs(r.end.y - 150) < 0.01);
  const far = solveTwoBone(a, { x: 100, y: 400 }, 36, 32, "out");
  assert.ok(Math.abs(Math.hypot(far.end.x - a.x, far.end.y - a.y) - 68) < 0.05, "yetmasa — to'g'ri cho'ziladi");
});

test("skelet: har jins, qomat va pozada qo'l-oyoq uzunligi to'g'ri, tik turganda oyoq yerda", () => {
  for (const g of ["male", "female"] as const) {
    for (const tier of ["slim", "athletic", "robust"] as const) {
      for (const pose of ["idle", "celebrate", "morning_stretch", "resting", "shoe_tie"] as const) {
        const rig = solveRig(pose, bodyDims(g, tier));
        for (const arm of rig.arms) {
          assert.ok(Math.abs(Math.hypot(arm.mid.x - arm.root.x, arm.mid.y - arm.root.y) - LEN.upper) < 0.05, `${g}/${tier}/${pose} yelka`);
          assert.ok(Math.abs(Math.hypot(arm.end.x - arm.mid.x, arm.end.y - arm.mid.y) - LEN.fore) < 0.05, `${g}/${tier}/${pose} bilak`);
        }
        for (const leg of rig.legs) {
          assert.ok(Math.abs(Math.hypot(leg.end.x - leg.mid.x, leg.end.y - leg.mid.y) - LEN.shin) < 0.05, `${g}/${tier}/${pose} boldir`);
          if (pose !== "celebrate") assert.ok(Math.abs(leg.end.y - GROUND_Y) < 1.5, `${g}/${tier}/${pose} oyoq yerda: ${leg.end.y}`);
        }
      }
    }
  }
});

test("manifest: faqat png/webp, papkadan chiqmaydi; poza varianti ustun", () => {
  assert.equal(parseManifest(null), null);
  assert.equal(parseManifest({ layers: {} }), null);
  const m = parseManifest({
    layers: {
      "body/male_athletic": "body/male_athletic.webp",
      "body/male_athletic@celebrate": "body/male_athletic_celebrate.png",
      "top/top_hoodie": "../secret.png",
      "head/head_cap": "/abs/cap.png",
      "shoes/shoes_neon": "shoes/neon.svg",
      "bottom/bottom_shorts": "https://evil.example/x.png",
    },
  });
  assert.deepEqual(Object.keys(m!.layers).sort(), ["body/male_athletic", "body/male_athletic@celebrate"]);
  assert.equal(resolveLayer(m, "body/male_athletic", "celebrate"), "/assets/character/2d/body/male_athletic_celebrate.png");
  assert.equal(resolveLayer(m, "body/male_athletic", "idle"), "/assets/character/2d/body/male_athletic.webp");
  assert.equal(resolveLayer(m, "top/top_hoodie", "idle"), null);
  assert.equal(resolveLayer(null, "body/male_athletic", "idle"), null);
});

test("Kiyimlar bo'limi yashirin: bayroq o'chiq, boshqa sahifalardan havola yo'q", async () => {
  const { WARDROBE_ENABLED } = await import("../src/config/features.ts");
  assert.equal(WARDROBE_ENABLED, false, "kiyim qatlamlari rasmga chizilmaguncha o'chiq turadi");
  const walk = (dir: URL): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : /\.tsx?$/.test(e.name) ? [new URL(e.name, dir).pathname] : []);
  const offenders = walk(new URL("../src/", import.meta.url))
    .filter((f) => !/pages[\/]Store\.tsx$|features[\/]store[\/]/.test(decodeURIComponent(f)))
    .filter((f) => fs.readFileSync(f.replace(/^\/([A-Za-z]:)/, "$1"), "utf8").includes("tab=wearables"));
  assert.deepEqual(offenders, []);
});
