// Zaxira 3D manekan: VRM model hali qo'yilmagan yoki yuklanmagan paytda.
// VRM normallashtirilgan skeleti bilan bir xil suyak nomlari va T-poza,
// shuning uchun clips.ts dagi animatsiyalar ikkalasida ham bir xil ishlaydi.
// Shakllar oddiy (kapsula, ellipsoid), jins va BMI bo'yicha o'lchami o'zgaradi.
import * as THREE from "three";
import type { HumanBone } from "./clips";
import { themeService } from "../../services/themeService";
import { brandHex } from "../../utils/theme";

export interface MannequinOptions {
  gender: "male" | "female";
  /** BMI (18..35+) — tana kengligi */
  bmi: number;
}

export interface Rig {
  root: THREE.Object3D;
  bones: Record<HumanBone, THREE.Object3D>;
  /** Son suyagining tinch holatdagi balandligi (m) */
  hipsHeight: number;
  dispose: () => void;
}

/** BMI -> tana kengligi koeffitsienti (22 — 1.0) */
export function widthFactor(bmi: number): number {
  const b = Math.min(38, Math.max(16, bmi || 22));
  return b <= 22 ? 1 - (22 - b) * 0.035 : 1 + (b - 22) * 0.045;
}

export function buildMannequin({ gender, bmi }: MannequinOptions): Rig {
  const w = widthFactor(bmi);
  const female = gender === "female";
  const h = female ? 0.95 : 1;
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.08, ...extra });
    mats.push(m);
    return m;
  };
  const skin = mat("#e8c4a2");
  const shirt = mat("#334155");
  const shorts = mat("#1e293b");
  const hair = mat(female ? "#2b1c18" : "#1b2232", { roughness: 0.8 });
  const theme = themeService.get();
  const accent = mat(brandHex(theme), { emissive: brandHex(theme, 800), emissiveIntensity: 0.6 });
  const eye = mat("#0a0f1a", { roughness: 0.3 });

  const bone = (name: string, parent: THREE.Object3D | null, x: number, y: number, z = 0) => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(x, y, z);
    parent?.add(o);
    return o;
  };

  /** Kapsula: suyakdan `dir` yo'nalishda `len` uzunlikda */
  const limb = (parent: THREE.Object3D, len: number, r: number, dir: "x" | "-x" | "-y" | "y", m: THREE.Material) => {
    const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2), 6, 14);
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    if (dir === "x" || dir === "-x") mesh.rotation.z = Math.PI / 2;
    const s = dir === "x" ? 1 : dir === "-x" ? -1 : 0;
    const t = dir === "y" ? 1 : dir === "-y" ? -1 : 0;
    mesh.position.set((s * len) / 2, (t * len) / 2, 0);
    parent.add(mesh);
    return mesh;
  };

  const blob = (parent: THREE.Object3D, rx: number, ry: number, rz: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const g = new THREE.SphereGeometry(1, 24, 16);
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.scale.set(rx, ry, rz);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  const hipsY = 0.95 * h;
  const shoulderW = (female ? 0.115 : 0.14) * h + 0.02 * (w - 1);
  const hipW = (female ? 0.1 : 0.088) * h * (0.9 + 0.1 * w);

  const hips = bone("hips", root, 0, hipsY);
  const spine = bone("spine", hips, 0, 0.1 * h);
  const chest = bone("chest", spine, 0, 0.12 * h);
  const upperChest = bone("upperChest", chest, 0, 0.1 * h);
  const neck = bone("neck", upperChest, 0, 0.11 * h);
  const head = bone("head", neck, 0, 0.08 * h);

  const lShoulder = bone("leftShoulder", upperChest, 0.03, 0.06 * h);
  const lUpperArm = bone("leftUpperArm", lShoulder, shoulderW, 0);
  const lLowerArm = bone("leftLowerArm", lUpperArm, 0.27 * h, 0);
  const lHand = bone("leftHand", lLowerArm, 0.25 * h, 0);
  const rShoulder = bone("rightShoulder", upperChest, -0.03, 0.06 * h);
  const rUpperArm = bone("rightUpperArm", rShoulder, -shoulderW, 0);
  const rLowerArm = bone("rightLowerArm", rUpperArm, -0.27 * h, 0);
  const rHand = bone("rightHand", rLowerArm, -0.25 * h, 0);

  const lUpperLeg = bone("leftUpperLeg", hips, hipW, -0.06 * h);
  const lLowerLeg = bone("leftLowerLeg", lUpperLeg, 0, -0.42 * h);
  const lFoot = bone("leftFoot", lLowerLeg, 0, -0.4 * h);
  const rUpperLeg = bone("rightUpperLeg", hips, -hipW, -0.06 * h);
  const rLowerLeg = bone("rightLowerLeg", rUpperLeg, 0, -0.42 * h);
  const rFoot = bone("rightFoot", rLowerLeg, 0, -0.4 * h);

  // Tana
  blob(hips, (female ? 0.16 : 0.145) * w, 0.11 * h, 0.11 * w, shorts, 0, 0.01);
  blob(spine, 0.13 * w, 0.12 * h, 0.1 * w * (w > 1.2 ? 1.15 : 1), shirt, 0, 0.06 * h, 0.005 * (w - 1));
  blob(upperChest, (female ? 0.15 : 0.175) * (0.85 + 0.15 * w), 0.14 * h, 0.105 * (0.85 + 0.15 * w), shirt, 0, -0.01);
  if (female) {
    blob(upperChest, 0.05, 0.045, 0.045, shirt, 0.055, -0.04, 0.08);
    blob(upperChest, 0.05, 0.045, 0.045, shirt, -0.055, -0.04, 0.08);
  }
  limb(neck, 0.1 * h, 0.042 * (0.9 + 0.1 * w), "y", skin);

  // Bosh, yuz, soch
  blob(head, 0.1, 0.12, 0.11, skin, 0, 0.1 * h);
  blob(head, 0.016, 0.022, 0.01, eye, 0.038, 0.105 * h, 0.1);
  blob(head, 0.016, 0.022, 0.01, eye, -0.038, 0.105 * h, 0.1);
  blob(head, 0.106, 0.075, 0.115, hair, 0, 0.165 * h, -0.008);
  if (female) {
    blob(head, 0.045, 0.1, 0.045, hair, 0, 0.1 * h, -0.13);
    blob(head, 0.018, 0.018, 0.018, accent, 0, 0.16 * h, -0.115);
  }

  // Qo'llar
  for (const [ua, la, hand, d] of [[lUpperArm, lLowerArm, lHand, "x"], [rUpperArm, rLowerArm, rHand, "-x"]] as const) {
    limb(ua, 0.27 * h, 0.046 * (0.85 + 0.15 * w), d, skin);
    blob(ua, 0.06 * (0.85 + 0.15 * w), 0.055, 0.058, shirt, d === "x" ? 0.04 : -0.04, 0);
    limb(la, 0.25 * h, 0.038 * (0.85 + 0.15 * w), d, skin);
    blob(hand, 0.042, 0.035, 0.03, skin, d === "x" ? 0.03 : -0.03, 0);
  }

  // Oyoqlar va krossovkalar
  for (const [ul, ll, foot] of [[lUpperLeg, lLowerLeg, lFoot], [rUpperLeg, rLowerLeg, rFoot]] as const) {
    limb(ul, 0.42 * h, 0.072 * (0.8 + 0.2 * w), "-y", shorts);
    limb(ll, 0.4 * h, 0.052 * (0.85 + 0.15 * w), "-y", skin);
    const g = new THREE.BoxGeometry(0.095, 0.06, 0.24);
    geos.push(g);
    const shoe = new THREE.Mesh(g, accent);
    shoe.position.set(0, -0.025, 0.055);
    foot.add(shoe);
  }

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; }
  });

  const bones = {
    hips, spine, chest, upperChest, neck, head,
    leftShoulder: lShoulder, leftUpperArm: lUpperArm, leftLowerArm: lLowerArm, leftHand: lHand,
    rightShoulder: rShoulder, rightUpperArm: rUpperArm, rightLowerArm: rLowerArm, rightHand: rHand,
    leftUpperLeg: lUpperLeg, leftLowerLeg: lLowerLeg, leftFoot: lFoot,
    rightUpperLeg: rUpperLeg, rightLowerLeg: rLowerLeg, rightFoot: rFoot,
  } satisfies Record<HumanBone, THREE.Object3D>;

  return {
    root,
    bones,
    hipsHeight: hipsY,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
