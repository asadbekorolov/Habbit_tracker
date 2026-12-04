// 3D avatar animatsiyalari — VRM gumanoid suyaklari uchun kalit kadrlar.
// Sof modul (three.js'siz, testlanadi). Bir xil kliplar VRM modelda ham,
// zaxira manekanda ham ishlaydi: ikkalasining normallashtirilgan skeleti
// T-pozada, burchaklar 0, personaj +Z ga qaragan, chap qo'li +X tomonda.
//
// Burchaklar gradusda, Euler "XYZ" (ota suyak koordinatasida avval Z, keyin
// Y, keyin X): chap yelka z=-72 — qo'l pastga; keyin x<0 — oldinga siltash.
// hips — son markazining siljishi, son balandligiga nisbatan (0.1 = 10%).
// yaw — butun modelni vertikal o'q atrofida burish (otjimaniye yon tomondan).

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

export interface Clip {
  /** Bir aylanish yoki bir martalik davomiylik, soniya */
  duration: number;
  loop: boolean;
  /** t — 0..1 (duration ulushi), tartiblangan */
  keys: { t: number; pose: Pose }[];
}

/** Holatlar (aylanuvchi) va harakatlar (bir martalik). Jang uchun ham shu nomlar. */
export type AvatarState = "idle" | "stretch" | "rest" | "run" | "pushup" | "guard";
export type AvatarAction = "celebrate" | "wave" | "punch" | "hit";
export type ClipName = AvatarState | AvatarAction;

// ─── Asosiy pozalar ─────────────────────────────────────────────────────
const ARMS_DOWN: Pose["bones"] = {
  leftUpperArm: [0, 0, -75], rightUpperArm: [0, 0, 75],
  leftLowerArm: [0, -10, 0], rightLowerArm: [0, 10, 0],
};

const pose = (bones: Pose["bones"], extra: Omit<Pose, "bones"> = {}): Pose => ({ bones: { ...ARMS_DOWN, ...bones }, ...extra });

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
  // Kechki dam olish: qo'llar bosh ortida, sekin nafas
  rest: {
    duration: 5, loop: true,
    keys: [
      { t: 0, pose: pose({ leftUpperArm: [0, 30, 40], rightUpperArm: [0, -30, -40], leftLowerArm: [0, 140, 0], rightLowerArm: [0, -140, 0], head: [-10, 0, 3], spine: [-3, 0, 0] }, { face: { relaxed: 1 } }) },
      { t: 0.5, pose: pose({ leftUpperArm: [0, 32, 44], rightUpperArm: [0, -32, -44], leftLowerArm: [0, 140, 0], rightLowerArm: [0, -140, 0], head: [-14, 0, -3], spine: [-6, 0, 0], chest: [-3, 0, 0] }, { hips: [0, 0.006, 0], face: { relaxed: 1 } }) },
      { t: 1, pose: pose({ leftUpperArm: [0, 30, 40], rightUpperArm: [0, -30, -40], leftLowerArm: [0, 140, 0], rightLowerArm: [0, -140, 0], head: [-10, 0, 3], spine: [-3, 0, 0] }, { face: { relaxed: 1 } }) },
    ],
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
  // Otjimaniye (yon tomondan): tana gorizontal, tirsaklar bukiladi
  pushup: {
    duration: 1.6, loop: true,
    keys: [
      { t: 0, pose: { yaw: 90, hips: [0, -0.58, 0], bones: {
        hips: [78, 0, 0], neck: [-35, 0, 0], head: [-15, 0, 0],
        leftUpperArm: [12, -90, 0], rightUpperArm: [12, 90, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0],
        leftUpperLeg: [0, 0, -3], rightUpperLeg: [0, 0, 3], leftFoot: [-60, 0, 0], rightFoot: [-60, 0, 0],
      } } },
      { t: 0.5, pose: { yaw: 90, hips: [0, -0.79, 0], bones: {
        hips: [85, 0, 0], neck: [-40, 0, 0], head: [-15, 0, 0],
        leftUpperArm: [88, -90, 0], rightUpperArm: [88, 90, 0], leftLowerArm: [0, 0, 88], rightLowerArm: [0, 0, -88],
        leftUpperLeg: [0, 0, -3], rightUpperLeg: [0, 0, 3], leftFoot: [-60, 0, 0], rightFoot: [-60, 0, 0],
      }, face: { surprised: 0.3 } } },
      { t: 1, pose: { yaw: 90, hips: [0, -0.58, 0], bones: {
        hips: [78, 0, 0], neck: [-35, 0, 0], head: [-15, 0, 0],
        leftUpperArm: [12, -90, 0], rightUpperArm: [12, 90, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0],
        leftUpperLeg: [0, 0, -3], rightUpperLeg: [0, 0, 3], leftFoot: [-60, 0, 0], rightFoot: [-60, 0, 0],
      } } },
    ],
  },
  // Jang turishi: oyoqlar keng, mushtlar yuz oldida
  guard: {
    duration: 1.4, loop: true,
    keys: [
      { t: 0, pose: pose({
        hips: [0, -20, 0], spine: [6, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-20, 0, -8], leftLowerLeg: [30, 0, 0], rightUpperLeg: [10, 0, 8], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.06, 0], grip: 1 }) },
      { t: 0.5, pose: pose({
        hips: [0, -20, 0], spine: [8, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-24, 0, -8], leftLowerLeg: [36, 0, 0], rightUpperLeg: [8, 0, 8], rightLowerLeg: [30, 0, 0],
        leftUpperArm: [-48, -30, -70], rightUpperArm: [-38, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.075, 0], grip: 1 }) },
      { t: 1, pose: pose({
        hips: [0, -20, 0], spine: [6, 10, 0], head: [0, 15, 0],
        leftUpperLeg: [-20, 0, -8], leftLowerLeg: [30, 0, 0], rightUpperLeg: [10, 0, 8], rightLowerLeg: [25, 0, 0],
        leftUpperArm: [-45, -30, -70], rightUpperArm: [-35, 30, 70], leftLowerArm: [0, -120, 0], rightLowerArm: [0, 120, 0],
      }, { hips: [0, -0.06, 0], grip: 1 }) },
    ],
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
export function stateForContext(context: "idle" | "shoe_tie" | "morning_stretch" | "resting"): AvatarState {
  switch (context) {
    case "shoe_tie": return "pushup";
    case "morning_stretch": return "stretch";
    case "resting": return "rest";
    default: return "idle";
  }
}
