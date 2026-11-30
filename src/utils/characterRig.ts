// 2D personaj skeleti: qomat o'lchamlari, pozalar va ikki bo'g'inli IK.
// Koordinatalar SVG viewBox "0 0 200 300" da. Kiyim qatlamlari ham shu
// nuqtalarga chiziladi — shuning uchun har qanday pozada tanaga yopishib turadi.
import type { BodyTier, CharacterPose, Gender } from "./characterState";

export interface Pt { x: number; y: number }

export const CX = 100;
export const BASE_HIP_Y = 182;
export const GROUND_Y = 274;
export const LEN = { torso: 62, upper: 36, fore: 32, thigh: 46, shin: 44, neck: 9 } as const;

/** Yarim kengliklar (sh — yelka, wa — bel, hp — son) va bo'g'in qalinliklari */
export interface BodyDims {
  sh: number; wa: number; hp: number;
  arm: number; fore: number; thigh: number; shin: number;
}

const DIMS: Record<Gender, Record<BodyTier, BodyDims>> = {
  male: {
    slim:     { sh: 23, wa: 15, hp: 15, arm: 9,  fore: 8,  thigh: 12, shin: 10 },
    athletic: { sh: 27, wa: 17, hp: 17, arm: 11, fore: 9.5, thigh: 14, shin: 11.5 },
    robust:   { sh: 30, wa: 24, hp: 22, arm: 13, fore: 11, thigh: 17, shin: 13.5 },
  },
  female: {
    slim:     { sh: 19, wa: 13, hp: 17, arm: 8,  fore: 7,  thigh: 12, shin: 9.5 },
    athletic: { sh: 22, wa: 15, hp: 20, arm: 9,  fore: 8,  thigh: 14, shin: 11 },
    robust:   { sh: 26, wa: 21, hp: 24, arm: 11, fore: 9.5, thigh: 17, shin: 13 },
  },
};

export function bodyDims(gender: Gender, tier: BodyTier): BodyDims {
  return DIMS[gender][tier];
}

export type FaceMode = "smile" | "joy" | "calm" | "sleepy" | "focus";

export interface PoseSpec {
  hipDy: number;
  /** Ustki tana qiyaligi (gradus, soat yo'nalishi bo'yicha, son markazi atrofida) */
  lean: number;
  torsoScale: number;
  headTilt: number;
  /** Qo'l va to'piq nishonlari (dunyo koordinatasi): [chap, o'ng] */
  hands: [Pt, Pt];
  ankles: [Pt, Pt];
  elbows: "out" | "in";
  knees: "out" | "in";
  face: FaceMode;
  /** Son qisqarishi (cho'qqayganda son tomoshabin tomonga qaraydi) */
  thighScale?: number;
}

export function poseSpec(pose: CharacterPose, d: BodyDims): PoseSpec {
  const legX = d.hp - d.thigh * 0.5 + 1;
  const stand: [Pt, Pt] = [{ x: CX - legX, y: GROUND_Y }, { x: CX + legX, y: GROUND_Y }];
  switch (pose) {
    case "celebrate":
      return {
        hipDy: -2, lean: 0, torsoScale: 1, headTilt: 0,
        hands: [{ x: CX - d.sh - 30, y: 52 }, { x: CX + d.sh + 30, y: 52 }],
        ankles: [{ x: CX - legX - 6, y: GROUND_Y - 2 }, { x: CX + legX + 6, y: GROUND_Y - 2 }],
        elbows: "out", knees: "out", face: "joy",
      };
    case "morning_stretch":
      return {
        hipDy: 0, lean: 0, torsoScale: 1, headTilt: 0,
        hands: [{ x: CX - 5, y: 56 }, { x: CX + 5, y: 56 }],
        ankles: stand, elbows: "out", knees: "out", face: "calm",
      };
    case "resting":
      return {
        hipDy: 1, lean: 0, torsoScale: 1, headTilt: -7,
        hands: [{ x: CX - 11, y: 84 }, { x: CX + 11, y: 84 }],
        ankles: stand, elbows: "out", knees: "out", face: "sleepy",
      };
    case "shoe_tie":
      // Cho'qqayib o'ng krossovkani bog'layapti: son va gavda oldinga qisqargan
      return {
        hipDy: 56, lean: 4, torsoScale: 0.78, headTilt: 12, thighScale: 0.34,
        hands: [{ x: CX + 7, y: 258 }, { x: CX + 22, y: 262 }],
        ankles: [{ x: CX - 22, y: GROUND_Y }, { x: CX + 20, y: GROUND_Y }],
        elbows: "out", knees: "out", face: "focus",
      };
    case "idle":
    default:
      return {
        hipDy: 0, lean: 0, torsoScale: 1, headTilt: 0,
        hands: [{ x: CX - d.sh - 5, y: 190 }, { x: CX + d.sh + 5, y: 190 }],
        ankles: stand, elbows: "out", knees: "out", face: "smile",
      };
  }
}

/** Ikki bo'g'inli IK: a — ildiz, t — nishon; mid — tirsak/tizza */
export function solveTwoBone(a: Pt, t: Pt, l1: number, l2: number, prefer: "out" | "in"): { mid: Pt; end: Pt } {
  const dx = t.x - a.x;
  const dy = t.y - a.y;
  const d = Math.hypot(dx, dy) || 0.0001;
  const max = l1 + l2 - 0.01;
  const min = Math.abs(l1 - l2) + 0.01;
  const dc = Math.min(max, Math.max(min, d));
  const ux = dx / d;
  const uy = dy / d;
  const end = { x: a.x + ux * dc, y: a.y + uy * dc };
  const along = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const bx = a.x + ux * along;
  const by = a.y + uy * along;
  const m1 = { x: bx - uy * h, y: by + ux * h };
  const m2 = { x: bx + uy * h, y: by - ux * h };
  const out1 = Math.abs(m1.x - CX) >= Math.abs(m2.x - CX);
  const mid = (prefer === "out") === out1 ? m1 : m2;
  return { mid, end };
}

function rotateAround(p: Pt, c: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const x = p.x - c.x;
  const y = p.y - c.y;
  return { x: c.x + x * cos - y * sin, y: c.y + x * sin + y * cos };
}

export interface Limb { root: Pt; mid: Pt; end: Pt }

export interface Rig {
  spec: PoseSpec;
  dims: BodyDims;
  /** Son markazi (ustki tana shu nuqta atrofida qiyshayadi) */
  hip: Pt;
  /** Quyidagilar ustki tana guruhining ichki koordinatasida */
  shoulderY: number;
  neckTop: Pt;
  head: Pt;
  arms: [Limb, Limb];
  /** Oyoqlar — dunyo koordinatasida */
  legs: [Limb, Limb];
}

export function solveRig(pose: CharacterPose, d: BodyDims): Rig {
  const spec = poseSpec(pose, d);
  const hip = { x: CX, y: BASE_HIP_Y + spec.hipDy };
  const shoulderY = hip.y - LEN.torso * spec.torsoScale;
  const neckTop = { x: CX, y: shoulderY - LEN.neck + 2 };
  const head = { x: CX, y: neckTop.y - 18 };

  const arms = ([-1, 1] as const).map((side, i) => {
    const root = { x: CX + side * (d.sh - d.arm * 0.45), y: shoulderY + 5 };
    const target = rotateAround(spec.hands[i], hip, -spec.lean);
    const { mid, end } = solveTwoBone(root, target, LEN.upper, LEN.fore, spec.elbows);
    return { root, mid, end };
  }) as [Limb, Limb];

  const legs = ([-1, 1] as const).map((side, i) => {
    const root = { x: CX + side * (d.hp - d.thigh * 0.5), y: hip.y + 2 };
    const { mid, end } = solveTwoBone(root, spec.ankles[i], LEN.thigh * (spec.thighScale ?? 1), LEN.shin, spec.knees);
    return { root, mid, end };
  }) as [Limb, Limb];

  return { spec, dims: d, hip, shoulderY, neckTop, head, arms, legs };
}

export function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
