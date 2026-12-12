// 3D avatar kliplari (src/features/avatar3d/clips.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLIPS, HUMAN_BONES, isClipDone, lerpPose, sampleClip, stateForActivity, stateForContext, type ClipName, type Pose } from "../src/features/avatar3d/clips.ts";
import { HABIT_ACTIVITIES } from "../src/utils/habitActivity.ts";

/** Ikki poza bir xilmi (yo'q suyak = 0, kichik kasr farqi hisobga olinmaydi) */
function assertPoseClose(a: Pose, b: Pose, msg: string) {
  const near = (x: number, y: number) => Math.abs(x - y) < 1e-6;
  for (const bone of HUMAN_BONES) {
    const va = a.bones[bone] ?? [0, 0, 0];
    const vb = b.bones[bone] ?? [0, 0, 0];
    assert.ok(va.every((x, i) => near(x, vb[i])), `${msg}: ${bone} ${va} != ${vb}`);
  }
  const ha = a.hips ?? [0, 0, 0];
  const hb = b.hips ?? [0, 0, 0];
  assert.ok(ha.every((x, i) => near(x, hb[i])), `${msg}: hips`);
  assert.ok(near(a.yaw ?? 0, b.yaw ?? 0), `${msg}: yaw`);
}

test("har bir klip to'g'ri tuzilgan", () => {
  for (const [name, clip] of Object.entries(CLIPS) as [ClipName, (typeof CLIPS)[ClipName]][]) {
    assert.ok(clip.duration > 0, name);
    assert.equal(clip.keys[0].t, 0, `${name}: birinchi kadr t=0`);
    assert.equal(clip.keys[clip.keys.length - 1].t, 1, `${name}: oxirgi kadr t=1`);
    for (let i = 1; i < clip.keys.length; i++) assert.ok(clip.keys[i].t > clip.keys[i - 1].t, `${name}: tartib`);
    for (const k of clip.keys) {
      for (const [bone, v] of Object.entries(k.pose.bones)) {
        assert.ok((HUMAN_BONES as readonly string[]).includes(bone), `${name}: noma'lum suyak ${bone}`);
        assert.ok(v!.every((x) => Number.isFinite(x) && Math.abs(x) <= 180), `${name}.${bone}: burchak`);
      }
    }
    if (clip.loop) {
      assertPoseClose(clip.keys[0].pose, clip.keys[clip.keys.length - 1].pose, `${name}: aylanuvchi klip boshi va oxiri bir xil (sakrashsiz)`);
    }
  }
});

test("namuna olish: aylanuvchi davriy, bir martalik oxirida qoladi", () => {
  const run = CLIPS.run;
  assertPoseClose(sampleClip(run, 0), sampleClip(run, run.duration * 3), "run davriy");
  const c = CLIPS.celebrate;
  assertPoseClose(sampleClip(c, c.duration * 5), c.keys[c.keys.length - 1].pose, "celebrate oxiri");
  assert.equal(isClipDone(c, c.duration - 0.01), false);
  assert.equal(isClipDone(c, c.duration), true);
  assert.equal(isClipDone(run, 99), false);
});

test("oraliq kadr ikki kalit orasida", () => {
  const p = lerpPose({ bones: { head: [0, 0, 0] }, hips: [0, 0, 0] }, { bones: { head: [10, 20, -30] }, hips: [0, 1, 0], yaw: 90 }, 0.5);
  assert.deepEqual(p.bones.head, [5, 10, -15]);
  assert.deepEqual(p.hips, [0, 0.5, 0]);
  assert.equal(p.yaw, 45);
});

test("kontekst -> holat", () => {
  assert.equal(stateForContext("shoe_tie"), "pushup");
  assert.equal(stateForContext("morning_stretch"), "stretch");
  assert.equal(stateForContext("resting"), "rest");
  assert.equal(stateForContext("idle"), "idle");
});

test("faqat male.vrm / female.vrm build'ga kiradi; namunalar git'da yo'q", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/features/avatar3d/avatarModels.ts", import.meta.url), "utf8");
  assert.ok(src.includes('import.meta.glob<string>("../../assets/avatars/{male,female}.vrm"'), "glob faqat ikki nom");
  const gi = fs.readFileSync(new URL("../.gitignore", import.meta.url), "utf8");
  assert.ok(gi.includes("src/assets/avatars/AvatarSample_*.vrm"), "VRoid namunalari .gitignore da");
});

test("odat harakati -> aylanuvchi holat", () => {
  for (const a of HABIT_ACTIVITIES) {
    const state = stateForActivity(a);
    assert.ok(CLIPS[state], `${a}: klip bor`);
    assert.equal(CLIPS[state].loop, true, `${a}: holat aylanuvchi`);
  }
  assert.equal(stateForActivity("workout"), "pushup");
  assert.equal(stateForActivity("read"), "read");
  assert.equal(stateForActivity("learn"), "read");
  assert.equal(stateForActivity("drink"), "drink");
  assert.equal(stateForActivity("meditate"), "meditate");
  assert.equal(CLIPS.read.prop, "book");
  assert.equal(CLIPS.drink.prop, "glass");
  assert.equal(CLIPS.idle.prop, undefined, "oddiy holatda buyum yo'q");
});

test("yerdagi holatlar: ground / plank / view bayroqlari", () => {
  const grounded = (Object.keys(CLIPS) as (keyof typeof CLIPS)[]).filter((n) => CLIPS[n].ground).sort();
  assert.deepEqual(grounded, ["meditate", "pushup", "rest"]);
  // Qiyalik faqat otjimaniyada hisoblanadi va u doim yerda
  for (const n of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
    const c = CLIPS[n];
    if (c.plank) assert.ok(c.ground, `${n}: plank faqat ground bilan`);
    if (c.view) {
      assert.ok(c.view.zoom > 0.4 && c.view.zoom <= 1, `${n}: zoom chegarada`);
      assert.ok(c.view.y > 0 && c.view.y < 1, `${n}: y chegarada`);
    }
    // Yerdagi klip aylanuvchi bo'lishi kerak (bir martalik harakat tik holatda)
    if (c.ground) assert.ok(c.loop, `${n}: ground klip aylanuvchi`);
  }
  assert.equal(CLIPS.pushup.plank, true);
});
