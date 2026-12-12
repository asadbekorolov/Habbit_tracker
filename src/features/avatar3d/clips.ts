// 3D avatar animatsiyalari — VRM gumanoid suyaklari uchun kalit kadrlar.
// Sof modul (three.js'siz, testlanadi). Bir xil kliplar VRM modelda ham,
// zaxira manekanda ham ishlaydi: ikkalasining normallashtirilgan skeleti
// T-pozada, burchaklar 0, personaj +Z ga qaragan, chap qo'li +X tomonda.
//
// Burchaklar gradusda, Euler "XYZ" (ota suyak koordinatasida avval Z, keyin
// Y, keyin X): chap yelka z=-72 — qo'l pastga; keyin x<0 — oldinga siltash.
// hips — son markazining siljishi, son balandligiga nisbatan (0.1 = 10%).
// yaw — butun modelni vertikal o'q atrofida burish (otjimaniye yon tomondan).

import type { HabitActivity } from "../../utils/habitActivity";

export const HUMAN_BONES = [
  "hips", "spine", "chest", "upperChest", "neck", "head",
  "leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand",
  "rightShoulder", "rightUpperArm", "rightLowerArm", "rightHand",
  "leftUpperLeg", "leftLowerLeg", "leftFoot",
  "rightUpperLeg", "rightLowerLeg", "rightFoot",
] as const;
export type HumanBone = (typeof HUMAN_BONES)[number];

export type Vec3 = [number, number, number];

export interface Pose {
  bones: Partial<Record<HumanBone, Vec3>>;
  hips?: Vec3;
  yaw?: number;
  /** Yuz ifodasi: 0..1 (VRM: happy / relaxed / surprised) */
  face?: { happy?: number; relaxed?: number; surprised?: number };
  /** Qo'l siqish: 0 — bo'sh (barmoqlar yengil bukilgan), 1 — musht. Faqat VRM (barmoq suyaklari bor) */
  grip?: number;
}

/** Klip davomida qo'lda / yonida ko'rinadigan buyum (props.ts) */
export type PropKind = "book" | "screen" | "headphones" | "glass" | "mug" | "apple";

export interface Clip {
  /** Bir aylanish yoki bir martalik davomiylik, soniya */
  duration: number;
  loop: boolean;
  /** t — 0..1 (duration ulushi), tartiblangan */
  keys: { t: number; pose: Pose }[];
  prop?: PropKind;
  /**
   * Polga tayanish: eng past tayanch nuqtasi (oyoq uchi, tizza, kaft, o'tirg'ich)
   * polga tushadi va gavda taglik markaziga suriladi. Model nisbatlari har xil
   * (qo'l / oyoq uzunligi), shuning uchun balandlik klipda emas, sahnada topiladi.
   */
  ground?: boolean;
  /** Tayanib yotish: tana qiyaligi kaft va oyoq uchi bir tekislikda bo'ladigan qilib topiladi */
  plank?: boolean;
  /** Kamera: y — nishon balandligi (bo'yga nisbatan, odatda 0.5), zoom — masofa ko'paytuvchisi (<1 — yaqinroq) */
  view?: { y: number; zoom: number };
}

/** Holatlar (aylanuvchi) va harakatlar (bir martalik). Jang uchun ham shu nomlar. */
export type AvatarState =
  | "idle" | "stretch" | "rest" | "run" | "pushup" | "guard"
  | "read" | "write" | "meditate" | "drink" | "sip" | "eat" | "type" | "groove";
export type AvatarAction = "celebrate" | "wave" | "punch" | "hit";
export type ClipName = AvatarState | AvatarAction;

// ─── Asosiy pozalar ─────────────────────────────────────────────────────
const ARMS_DOWN: Pose["bones"] = {
  leftUpperArm: [0, 0, -75], rightUpperArm: [0, 0, 75],
  leftLowerArm: [0, -10, 0], rightLowerArm: [0, 10, 0],
};

const pose = (bones: Pose["bones"], extra: Omit<Pose, "bones"> = {}): Pose => ({ bones: { ...ARMS_DOWN, ...bones }, ...extra });

// Kitob ushlash: tirsaklar yonda, bilaklar ko'krak oldida, kaftlar tepaga
// (kitob chap kaft ustida — sahna uni qo'lga ergashtiradi), bosh pastga egilgan
const HOLD_BOOK: Pose["bones"] = {
  leftUpperArm: [-14, -21, -77], rightUpperArm: [-14, 21, 77],
  leftLowerArm: [0, -98, 0], rightLowerArm: [0, 98, 0],
  leftHand: [-94, 0, 0], rightHand: [-94, 0, 0],
  spine: [3, 0, 0], neck: [8, 0, 0], head: [18, 0, 0],
};

// Yozish: o'ng qo'l sahifa ustida (kaft pastga), chap qo'l kitobni ushlab turadi
const WRITE_HAND: Pose["bones"] = {
  rightUpperArm: [-22, 33, 75], rightLowerArm: [0, 104, 0], rightHand: [40, 0, 0],
};

// Ichish / yeyish: o'ng qo'l buyumni ko'krak oldida tik ushlaydi (kaft ichkariga,
// bosh barmoq tepada), og'izga olib boradi, so'ng tushiradi
const SIP_KEYS: Clip["keys"] = (() => {
  const hold = pose({ rightUpperArm: [-6, 22, 72], rightLowerArm: [0, 80, 0], rightHand: [-22, 0, 0], head: [4, 0, 0] }, { face: { relaxed: 0.5 }, grip: 0.45 });
  return [
    { t: 0, pose: hold },
    { t: 0.25, pose: pose({ rightUpperArm: [-7, 22, 71], rightLowerArm: [0, 83, 0], rightHand: [-22, 0, 0], head: [2, 0, 0] }, { face: { relaxed: 0.5 }, grip: 0.45 }) },
    { t: 0.45, pose: pose({ rightUpperArm: [-9, 22, 55], rightLowerArm: [0, 109, 0], rightHand: [-28, 0, 0], head: [-2, 0, 0] }, { face: { relaxed: 0.3 }, grip: 0.45 }) },
    { t: 0.62, pose: pose({ rightUpperArm: [-49, 28, 45.6], rightLowerArm: [0, 117, 0], rightHand: [-42, 0, 0], head: [-10, 0, 0], neck: [-4, 0, 0] }, { face: { happy: 0.4 }, grip: 0.45 }) },
    { t: 0.8, pose: pose({ rightUpperArm: [-8, 22, 70], rightLowerArm: [0, 86, 0], rightHand: [-22, 0, 0], head: [2, 0, 0] }, { face: { happy: 0.6 }, grip: 0.45 }) },
    { t: 1, pose: hold },
  ];
})();

export const CLIPS: Record<ClipName, Clip> = {
  // Nafas olish va yengil chayqalish
  idle: {
    duration: 4, loop: true,
    keys: [
      { t: 0, pose: pose({ spine: [0, 0, 0], chest: [0, 0, 0], head: [0, -2, 0] }) },
      { t: 0.5, pose: pose({ spine: [-1.5, 0, 1], chest: [-2, 0, 0], head: [2, 3, 0], leftUpperArm: [0, 0, -70], rightUpperArm: [0, 0, 70] }, { hips: [0, 0.004, 0] }) },
      { t: 1, pose: pose({ spine: [0, 0, 0], chest: [0, 0, 0], head: [0, -2, 0] }) },
    ],
  },
  // Tonggi kerilish: qo'llar tepada, yonga egilish
  stretch: {
    duration: 3.2, loop: true,
    keys: [
      { t: 0, pose: pose({ leftUpperArm: [0, 0, 82], rightUpperArm: [0, 0, -82], leftLowerArm: [0, 0, 25], rightLowerArm: [0, 0, -25], spine: [0, 0, 0], head: [-6, 0, 0] }, { face: { relaxed: 1 } }) },
      { t: 0.3, pose: pose({ leftUpperArm: [0, 0, 88], rightUpperArm: [0, 0, -78], leftLowerArm: [0, 0, 20], rightLowerArm: [0, 0, -30], spine: [0, 0, -10], chest: [0, 0, -6], head: [-6, 0, -4] }, { face: { relaxed: 1 } }) },
      { t: 0.5, pose: pose({ leftUpperArm: [0, 0, 82], rightUpperArm: [0, 0, -82], leftLowerArm: [0, 0, 25], rightLowerArm: [0, 0, -25], head: [-8, 0, 0] }, { hips: [0, 0.01, 0], face: { relaxed: 1 } }) },
      { t: 0.8, pose: pose({ leftUpperArm: [0, 0, 78], rightUpperArm: [0, 0, -88], leftLowerArm: [0, 0, 30], rightLowerArm: [0, 0, -20], spine: [0, 0, 10], chest: [0, 0, 6], head: [-6, 0, 4] }, { face: { relaxed: 1 } }) },
      { t: 1, pose: pose({ leftUpperArm: [0, 0, 82], rightUpperArm: [0, 0, -82], leftLowerArm: [0, 0, 25], rightLowerArm: [0, 0, -25], head: [-6, 0, 0] }, { face: { relaxed: 1 } }) },
    ],
  },
  // Dam olish / uyqu: chalqancha yotadi (yon tomondan), bir qo'l bosh ostida,
  // ikkinchisi qorinda, bir tizza bukilgan; sekin nafas. Balandlik — sahnada (ground).
  rest: {
    duration: 5, loop: true, ground: true, view: { y: 0.2, zoom: 0.74 },
    keys: [0, 0.5, 1].map((t) => {
      const inhale = t === 0.5;
      return {
        t,
        pose: {
          yaw: -90, hips: [0, -0.85, 0], face: { relaxed: 1 },
          bones: {
            hips: [-90, 0, 0], chest: [inhale ? -3 : 0, 0, 0], head: [inhale ? -5 : -3, 0, 5],
            leftUpperArm: [inhale ? 33 : 31, -60, -36.5], leftLowerArm: [0, -82, 0], leftHand: [-14, 0, 0],
            rightUpperArm: [-108, 43.6, 1.5], rightLowerArm: [0, 121, 0], rightHand: [-42, 0, 0],
            leftUpperLeg: [-52, 0, 0], leftLowerLeg: [98, 0, 0], leftFoot: [-6, 0, 0],
            rightUpperLeg: [0, 0, -4], rightFoot: [22, 0, 0],
          },
        },
      };
    }),
  },
  // Joyida yugurish
  run: {
    duration: 0.7, loop: true,
    keys: [
      { t: 0, pose: pose({
        spine: [8, 0, 0], head: [-6, 0, 0],
        leftUpperLeg: [-50, 0, 0], leftLowerLeg: [60, 0, 0], rightUpperLeg: [15, 0, 0], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [35, 0, -75], rightUpperArm: [-40, 0, 75], leftLowerArm: [0, -75, 0], rightLowerArm: [0, 75, 0],
      }, { hips: [0, -0.015, 0], yaw: 40 }) },
      { t: 0.25, pose: pose({
        spine: [8, 0, 0], head: [-6, 0, 0],
        leftUpperLeg: [-15, 0, 0], leftLowerLeg: [30, 0, 0], rightUpperLeg: [-15, 0, 0], rightLowerLeg: [30, 0, 0],
        leftUpperArm: [0, 0, -75], rightUpperArm: [0, 0, 75], leftLowerArm: [0, -75, 0], rightLowerArm: [0, 75, 0],
      }, { hips: [0, 0.025, 0], yaw: 40 }) },
      { t: 0.5, pose: pose({
        spine: [8, 0, 0], head: [-6, 0, 0],
        leftUpperLeg: [15, 0, 0], leftLowerLeg: [25, 0, 0], rightUpperLeg: [-50, 0, 0], rightLowerLeg: [60, 0, 0],
        leftUpperArm: [-40, 0, -75], rightUpperArm: [35, 0, 75], leftLowerArm: [0, -75, 0], rightLowerArm: [0, 75, 0],
      }, { hips: [0, -0.015, 0], yaw: 40 }) },
      { t: 0.75, pose: pose({
        spine: [8, 0, 0], head: [-6, 0, 0],
        leftUpperLeg: [-15, 0, 0], leftLowerLeg: [30, 0, 0], rightUpperLeg: [-15, 0, 0], rightLowerLeg: [30, 0, 0],
        leftUpperArm: [0, 0, -75], rightUpperArm: [0, 0, 75], leftLowerArm: [0, -75, 0], rightLowerArm: [0, 75, 0],
      }, { hips: [0, 0.025, 0], yaw: 40 }) },
      { t: 1, pose: pose({
        spine: [8, 0, 0], head: [-6, 0, 0],
        leftUpperLeg: [-50, 0, 0], leftLowerLeg: [60, 0, 0], rightUpperLeg: [15, 0, 0], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [35, 0, -75], rightUpperArm: [-40, 0, 75], leftLowerArm: [0, -75, 0], rightLowerArm: [0, 75, 0],
      }, { hips: [0, -0.015, 0], yaw: 40 }) },
    ],
  },
  // Otjimaniye (yon tomondan): kaftlar yelkadan kengroq, tirsaklar yonga bukiladi.
  // Tana qiyaligi va balandligi sahnada topiladi (plank + ground) — qo'l va oyoq
  // uchi har qanday modelda polda turadi. Bilak doim tik: yelka Y + bilak Y = -85.
  pushup: {
    duration: 1.8, loop: true, ground: true, plank: true, view: { y: 0.24, zoom: 0.74 },
    keys: [
      { t: 0, pose: { yaw: 90, hips: [0, -0.5, 0], bones: {
        hips: [70, 0, 0], neck: [-22, 0, 0], head: [-12, 0, 0],
        leftUpperArm: [14, -72, 0], rightUpperArm: [14, 72, 0], leftLowerArm: [0, -13, 0], rightLowerArm: [0, 13, 0],
        leftHand: [0, 0, 78], rightHand: [0, 0, -78],
        leftUpperLeg: [0, 0, 2], rightUpperLeg: [0, 0, -2], leftFoot: [-55, 0, 0], rightFoot: [-55, 0, 0],
      } } },
      { t: 0.5, pose: { yaw: 90, hips: [0, -0.7, 0], bones: {
        hips: [80, 0, 0], neck: [-26, 0, 0], head: [-14, 0, 0],
        leftUpperArm: [10, -8, 0], rightUpperArm: [10, 8, 0], leftLowerArm: [0, -77, 0], rightLowerArm: [0, 77, 0],
        leftHand: [0, 0, 78], rightHand: [0, 0, -78],
        leftUpperLeg: [0, 0, 2], rightUpperLeg: [0, 0, -2], leftFoot: [-55, 0, 0], rightFoot: [-55, 0, 0],
      }, face: { surprised: 0.3 } } },
      { t: 1, pose: { yaw: 90, hips: [0, -0.5, 0], bones: {
        hips: [70, 0, 0], neck: [-22, 0, 0], head: [-12, 0, 0],
        leftUpperArm: [14, -72, 0], rightUpperArm: [14, 72, 0], leftLowerArm: [0, -13, 0], rightLowerArm: [0, 13, 0],
        leftHand: [0, 0, 78], rightHand: [0, 0, -78],
        leftUpperLeg: [0, 0, 2], rightUpperLeg: [0, 0, -2], leftFoot: [-55, 0, 0], rightFoot: [-55, 0, 0],
      } } },
    ],
  },
  // Jang turishi: oyoqlar keng, mushtlar yuz oldida
  guard: {
    duration: 1.4, loop: true,
    keys: [
      { t: 0, pose: pose({
        hips: [0, -20, 0], spine: [6, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-20, 0, 10], leftLowerLeg: [30, 0, 0], rightUpperLeg: [10, 0, -10], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.06, 0], grip: 1 }) },
      { t: 0.5, pose: pose({
        hips: [0, -20, 0], spine: [8, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-24, 0, 10], leftLowerLeg: [36, 0, 0], rightUpperLeg: [8, 0, -10], rightLowerLeg: [30, 0, 0],
        leftUpperArm: [-48, -30, -70], rightUpperArm: [-38, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.075, 0], grip: 1 }) },
      { t: 1, pose: pose({
        hips: [0, -20, 0], spine: [6, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-20, 0, 10], leftLowerLeg: [30, 0, 0], rightUpperLeg: [10, 0, -10], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.06, 0], grip: 1 }) },
    ],
  },
  // Kitob o'qish: sahifaga qarab turadi, vaqti-vaqti bilan varaq ochadi
  read: {
    duration: 5, loop: true, prop: "book",
    keys: [
      { t: 0, pose: pose(HOLD_BOOK, { face: { relaxed: 0.6 } }) },
      { t: 0.35, pose: pose({ ...HOLD_BOOK, head: [21, -5, 0] }, { hips: [0, 0.004, 0], face: { relaxed: 0.6 } }) },
      { t: 0.55, pose: pose({ ...HOLD_BOOK, rightUpperArm: [-24, 34, 75], rightLowerArm: [0, 106, 0], rightHand: [-40, 0, 0], head: [18, 5, 0] }, { face: { relaxed: 0.4, happy: 0.3 } }) },
      { t: 0.7, pose: pose({ ...HOLD_BOOK, head: [20, 3, 0] }, { face: { relaxed: 0.6 } }) },
      { t: 1, pose: pose(HOLD_BOOK, { face: { relaxed: 0.6 } }) },
    ],
  },
  // Yozish: kitob ochiq, o'ng qo'l sahifa ustida yuradi
  write: {
    duration: 2.4, loop: true, prop: "book",
    keys: [
      { t: 0, pose: pose({ ...HOLD_BOOK, ...WRITE_HAND, head: [22, 0, 0] }, { face: { relaxed: 0.5 } }) },
      { t: 0.25, pose: pose({ ...HOLD_BOOK, ...WRITE_HAND, rightUpperArm: [-22, 38, 75], head: [22, -3, 0] }, { face: { relaxed: 0.5 } }) },
      { t: 0.5, pose: pose({ ...HOLD_BOOK, ...WRITE_HAND, head: [23, 0, 0] }, { face: { relaxed: 0.5 } }) },
      { t: 0.75, pose: pose({ ...HOLD_BOOK, ...WRITE_HAND, rightUpperArm: [-22, 28, 75], head: [22, 3, 0] }, { face: { relaxed: 0.5 } }) },
      { t: 1, pose: pose({ ...HOLD_BOOK, ...WRITE_HAND, head: [22, 0, 0] }, { face: { relaxed: 0.5 } }) },
    ],
  },
  // Xotirjamlik / ibodat: chordona qurib o'tiradi, kaftlar tizzada, sekin nafas.
  // Son suyagi tashqariga-oldinga, boldir ichkariga; balandlik sahnada topiladi (ground).
  meditate: {
    duration: 6, loop: true, ground: true, view: { y: 0.3, zoom: 0.66 },
    keys: [0, 0.5, 1].map((t) => {
      const inhale = t === 0.5;
      return {
        t,
        pose: pose({
          leftUpperLeg: [-167.6, 36.8, 88.3], rightUpperLeg: [-161.9, -36.5, -84.9],
          leftLowerLeg: [131.4, 0, 0], rightLowerLeg: [144.4, 0, 0],
          leftFoot: [25, 0, 0], rightFoot: [25, 0, 0],
          spine: [inhale ? 4 : 6, 0, 0], chest: [inhale ? -3 : 0, 0, 0], head: [inhale ? -1 : 3, 0, 0],
          // Kaftlar son ustida, tizza tomonda
          leftUpperArm: [-20, 0, inhale ? -70 : -71], rightUpperArm: [-20, 0, inhale ? 70 : 71],
          leftLowerArm: [0, -10, 0], rightLowerArm: [0, 10, 0],
          leftHand: [25, 0, 0], rightHand: [25, 0, 0],
        }, { hips: [0, inhale ? -0.845 : -0.85, 0], face: { relaxed: 1 } }),
      };
    }),
  },
  // Suv ichish
  drink: { duration: 4.5, loop: true, prop: "glass", keys: SIP_KEYS },
  // Choy / kofe
  sip: { duration: 4.5, loop: true, prop: "mug", keys: SIP_KEYS },
  // Sog'lom ovqat
  eat: { duration: 4, loop: true, prop: "apple", keys: SIP_KEYS },
  // Kod yozish: golografik klaviaturada barmoqlar yuguradi
  type: {
    duration: 1.2, loop: true, prop: "screen",
    keys: [0, 0.25, 0.5, 0.75, 1].map((t, i) => {
      const tapL = i === 1 ? -14 : 0;
      const tapR = i === 3 ? 14 : 0;
      return {
        t,
        pose: pose({
          leftUpperArm: [-14.6, -23, -72.8], rightUpperArm: [-14.6, 23, 72.8],
          leftLowerArm: [0, -74.7, 0], rightLowerArm: [0, 74.7, 0],
          // Kaftlar pastga (klaviatura ustida); bosishda kaft biroz egiladi
          leftHand: [68, 0, tapL], rightHand: [68, 0, tapR],
          spine: [5, 0, 0], head: [10, i === 2 ? 2 : 0, 0],
        }, { face: { relaxed: 0.3 } }),
      };
    }),
  },
  // Musiqa: quloqchinda, bosh va tana ritmga tebranadi
  groove: {
    duration: 1, loop: true, prop: "headphones",
    keys: [0, 0.25, 0.5, 0.75, 1].map((t, i) => {
      const beat = i % 2 === 1;
      const side = [-1, 0, 1, 0, -1][i];
      return {
        t,
        pose: pose({
          spine: [0, 0, side * 3], chest: [0, 0, side * 2], head: [beat ? 12 : 0, 0, -side * 3],
          leftUpperArm: [-12, -10, -76], rightUpperArm: [-12, 10, 76],
          leftLowerArm: [0, beat ? -55 : -40, 0], rightLowerArm: [0, beat ? 55 : 40, 0],
          leftUpperLeg: [beat ? -6 : 0, 0, 0], rightUpperLeg: [beat ? -6 : 0, 0, 0],
          leftLowerLeg: [beat ? 10 : 0, 0, 0], rightLowerLeg: [beat ? 10 : 0, 0, 0],
        }, { hips: [0, beat ? -0.012 : 0, 0], face: { happy: 0.8 } }),
      };
    }),
  },
  // G'alaba: cho'kish, sakrash, qo'llar tepada
  celebrate: {
    duration: 1.3, loop: false,
    keys: [
      { t: 0, pose: pose({}) },
      { t: 0.22, pose: pose({ leftUpperLeg: [-35, 0, 0], rightUpperLeg: [-35, 0, 0], leftLowerLeg: [60, 0, 0], rightLowerLeg: [60, 0, 0], spine: [12, 0, 0], leftUpperArm: [20, 0, -70], rightUpperArm: [20, 0, 70] }, { hips: [0, -0.09, 0], face: { happy: 1 } }) },
      { t: 0.45, pose: pose({ leftUpperArm: [0, 0, 80], rightUpperArm: [0, 0, -80], leftLowerArm: [0, 0, 10], rightLowerArm: [0, 0, -10], leftLowerLeg: [20, 0, 0], rightLowerLeg: [20, 0, 0], head: [-12, 0, 0] }, { hips: [0, 0.16, 0], face: { happy: 1 } }) },
      { t: 0.65, pose: pose({ leftUpperArm: [0, 0, 78], rightUpperArm: [0, 0, -78], leftUpperLeg: [-15, 0, 0], rightUpperLeg: [-15, 0, 0], leftLowerLeg: [30, 0, 0], rightLowerLeg: [30, 0, 0] }, { hips: [0, -0.03, 0], face: { happy: 1 } }) },
      { t: 1, pose: pose({ leftUpperArm: [0, 0, 76], rightUpperArm: [0, 0, -76], head: [-6, 0, 0] }, { face: { happy: 1 } }) },
    ],
  },
  // Qo'l silkitish (o'ng qo'l)
  wave: {
    duration: 1.6, loop: false,
    keys: [
      { t: 0, pose: pose({}) },
      { t: 0.2, pose: pose({ rightUpperArm: [0, 0, -60], rightLowerArm: [0, 0, -70], head: [0, 0, 5] }, { face: { happy: 1 } }) },
      { t: 0.4, pose: pose({ rightUpperArm: [0, 0, -60], rightLowerArm: [0, 0, -40], head: [0, 0, 5] }, { face: { happy: 1 } }) },
      { t: 0.6, pose: pose({ rightUpperArm: [0, 0, -60], rightLowerArm: [0, 0, -80], head: [0, 0, 5] }, { face: { happy: 1 } }) },
      { t: 0.8, pose: pose({ rightUpperArm: [0, 0, -60], rightLowerArm: [0, 0, -40], head: [0, 0, 5] }, { face: { happy: 1 } }) },
      { t: 1, pose: pose({}, { face: { happy: 0.5 } }) },
    ],
  },
  // Zarba (o'ng qo'l oldinga)
  punch: {
    duration: 0.7, loop: false,
    keys: [
      { t: 0, pose: pose({ leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0], spine: [0, 10, 0] }, { grip: 1 }) },
      { t: 0.35, pose: pose({ leftUpperArm: [-45, -30, -70], rightUpperArm: [0, 88, 10], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 5, 0], spine: [4, 18, 0], chest: [0, 10, 0], leftUpperLeg: [-10, 0, 0] }, { hips: [0, -0.02, 0], face: { surprised: 0.4 }, grip: 1 }) },
      { t: 1, pose: pose({ leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0], spine: [0, 10, 0] }, { grip: 1 }) },
    ],
  },
  // Zarba yeyish (orqaga silkinish)
  hit: {
    duration: 0.6, loop: false,
    keys: [
      { t: 0, pose: pose({}) },
      { t: 0.25, pose: pose({ spine: [-14, 0, 6], chest: [-8, 0, 0], head: [-18, 0, 8], leftUpperArm: [0, 0, -55], rightUpperArm: [0, 0, 55] }, { hips: [0, -0.02, 0], face: { surprised: 1 } }) },
      { t: 1, pose: pose({}) },
    ],
  },
};

// ─── Namuna olish ───────────────────────────────────────────────────────
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: Vec3 | undefined, b: Vec3 | undefined, t: number): Vec3 | undefined => {
  if (!a && !b) return undefined;
  const A = a ?? [0, 0, 0];
  const B = b ?? [0, 0, 0];
  return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
};

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const bones: Pose["bones"] = {};
  for (const name of HUMAN_BONES) {
    const v = lerpV(a.bones[name], b.bones[name], t);
    if (v) bones[name] = v;
  }
  const fa = a.face ?? {};
  const fb = b.face ?? {};
  return {
    bones,
    hips: lerpV(a.hips, b.hips, t),
    yaw: lerp(a.yaw ?? 0, b.yaw ?? 0, t),
    grip: lerp(a.grip ?? 0, b.grip ?? 0, t),
    face: {
      happy: lerp(fa.happy ?? 0, fb.happy ?? 0, t),
      relaxed: lerp(fa.relaxed ?? 0, fb.relaxed ?? 0, t),
      surprised: lerp(fa.surprised ?? 0, fb.surprised ?? 0, t),
    },
  };
}

/** Klipdan `time` soniyadagi poza (aylanuvchi — davriy, bir martalik — oxirida qoladi) */
export function sampleClip(clip: Clip, time: number): Pose {
  const raw = clip.duration > 0 ? time / clip.duration : 1;
  const u = clip.loop ? raw - Math.floor(raw) : Math.min(1, Math.max(0, raw));
  const keys = clip.keys;
  if (u <= keys[0].t) return keys[0].pose;
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i].t) {
      const a = keys[i - 1];
      const b = keys[i];
      const span = b.t - a.t || 1;
      return lerpPose(a.pose, b.pose, ease((u - a.t) / span));
    }
  }
  return keys[keys.length - 1].pose;
}

/** Bir martalik harakat tugadimi */
export function isClipDone(clip: Clip, time: number): boolean {
  return !clip.loop && time >= clip.duration;
}

// ─── Kontekst -> holat ──────────────────────────────────────────────────
/** characterState.ts kontekstidan 3D holatga */
export function stateForContext(context: "idle" | "shoe_tie" | "morning_stretch" | "resting"): "idle" | "pushup" | "stretch" | "rest" {
  switch (context) {
    case "shoe_tie": return "pushup";
    case "morning_stretch": return "stretch";
    case "resting": return "rest";
    default: return "idle";
  }
}

/** Navbatdagi odat harakati (utils/habitActivity.ts) -> 3D holat */
export function stateForActivity(activity: HabitActivity): AvatarState {
  return ACTIVITY_STATE[activity];
}

const ACTIVITY_STATE: Record<HabitActivity, AvatarState> = {
  workout: "pushup",
  run: "run",
  read: "read",
  learn: "read",
  write: "write",
  meditate: "meditate",
  pray: "meditate",
  drink: "drink",
  tea: "sip",
  eat: "eat",
  sleep: "rest",
  morning: "stretch",
  code: "type",
  music: "groove",
};
